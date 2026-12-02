"""A worker whose function process dies without reporting is retried with more memory.

Lithops 3.5.1 reported every such death as ``MemoryError('HANDLER', …)``. Lithops 3.9.0 does so only for
a SIGKILL and raises ``RuntimeError('HANDLER', reason)`` for any other death (``worker/handler.py``
``_jobrunner_death_reason``). On the client the future drops the ``'HANDLER'`` marker from the
arguments and sets ``_handler_exception`` (``future.py`` ``_raise_call_exception``), so the engine
recognises the death by that flag on the failed future.
"""

# pylint: disable=protected-access
import time

import pytest

import sm.engine.annotation_lithops.executor as executor_module
from sm.engine.annotation_lithops.executor import Executor
from sm.engine.tests.annotation_lithops.fakes import FakeStorage


class Future:
    def __init__(self, job_id, call_id):
        self.executor_id = 'ex'
        self.job_id = job_id
        self.call_id = call_id
        self.job_key = f'ex-{job_id}'
        self.error = False
        self.running = False
        self.activation_id = f'{job_id}-{call_id}'
        self.stats = {'worker_func_exec_time': 1.0, 'worker_peak_memory_end': 1024**2}
        now = time.time()
        self._call_status = {'worker_start_tstamp': now - 1, 'worker_end_tstamp': now}


class Futures(list):
    executor = None


def worker_death(reason='The function process was killed with SIGSEGV'):
    """What Lithops 3.9.0 raises on the client for handler.py's RuntimeError('HANDLER', reason)."""
    exc = RuntimeError('HANDLER', reason)
    exc.args = (exc.args[1],)  # future.py: the marker is dropped, only the message is kept
    return exc


class LithopsExecutor:
    """`get_result` fails call 0 of the first map(s) with `failures`, as a Lithops future would."""

    def __init__(self, failures):
        self.failures = list(failures)
        self.config = {'lithops': {'mode': 'serverless'}}
        self.memories = []
        self.compute_handler = type('CH', (), {'clear': lambda self, *a, **k: None})()
        self._func = self._args = None

    def map(self, func, args, runtime_memory=None, **kwargs):
        self.memories.append(runtime_memory)
        self._func, self._args = func, args
        return Futures(Future(f'M{len(self.memories):03d}', i) for i in range(len(args)))

    def get_result(self, futures):
        if self.failures:
            exc, from_handler = self.failures.pop(0)
            futures[0].error = True
            futures[0]._exception = (type(exc), exc, None)
            futures[0]._handler_exception = from_handler
            raise exc
        return [self._func(*a) for a in self._args]

    def clean(self, **kwargs):
        pass


def make_executor(monkeypatch, lithops_executor):
    monkeypatch.setattr(
        executor_module, 'generate_aws_executors', lambda cfg: {'aws_lambda': lithops_executor}
    )
    monkeypatch.setattr(executor_module, 'Storage', lambda cfg: FakeStorage())
    monkeypatch.setattr(executor_module, 'WATCHDOG_INTERVAL', 0.01)
    return Executor({'lithops': {'mode': 'hybrid'}})


def add_one(a):
    return a + 1


@pytest.mark.parametrize(
    'reason',
    [
        'The function process was killed with SIGSEGV',
        'The function process exited with code 3 before reporting its result',
    ],
)
def test_worker_death_is_retried_with_twice_the_memory(monkeypatch, caplog, reason):
    lx = LithopsExecutor([(worker_death(reason), True)])
    ex = make_executor(monkeypatch, lx)
    with caplog.at_level('WARNING', logger='engine.lithops-wrapper'):
        assert ex.map(add_one, [(1,), (2,)], runtime_memory=512) == [2, 3]
    assert lx.memories == [512, 1024]
    assert any(
        "raised <class 'RuntimeError'> with 512MB, retrying with 1024MB" in r.getMessage()
        for r in caplog.records
    )


def test_repeated_worker_death_stops_at_the_memory_limit(monkeypatch):
    failures = [(worker_death(), True) for _ in range(20)]
    lx = LithopsExecutor(failures)
    ex = make_executor(monkeypatch, lx)
    with pytest.raises(RuntimeError, match='SIGSEGV'):
        ex.map(add_one, [(1,)], runtime_memory=512, max_memory=2048)
    assert lx.memories == [512, 1024, 2048, 4096]  # the same doubling and limit as MemoryError


@pytest.mark.parametrize(
    'exc',
    [
        RuntimeError('Invocation failed: ConnectTimeoutError()'),
        RuntimeError('raised by the function itself'),
        # Marker-shaped args but the future's flag off: a state real Lithops does not produce
        # (it sets the flag for any 'HANDLER' first arg); it pins that the engine reads the flag
        RuntimeError('HANDLER', 'marker-shaped args, flag off'),
    ],
    ids=['invocation-failed', 'user-runtime-error', 'marker-args-but-flag-off'],
)
def test_other_runtime_errors_are_not_retried(monkeypatch, exc):
    lx = LithopsExecutor([(exc, False)])
    ex = make_executor(monkeypatch, lx)
    with pytest.raises(RuntimeError) as raised:
        ex.map(add_one, [(1,)], runtime_memory=512)
    assert raised.value is exc
    assert lx.memories == [512]


def test_flag_on_a_different_future_does_not_make_an_error_retryable(monkeypatch):
    lx = LithopsExecutor([(RuntimeError('raised by the function itself'), False)])
    real_get_result = lx.get_result

    def get_result(futures):
        futures[1]._handler_exception = True  # another call died; this exception is not that one
        futures[1]._exception = (RuntimeError, worker_death(), None)
        return real_get_result(futures)

    lx.get_result = get_result
    ex = make_executor(monkeypatch, lx)
    with pytest.raises(RuntimeError, match='raised by the function itself'):
        ex.map(add_one, [(1,), (2,)], runtime_memory=512)
    assert lx.memories == [512]


def _real_future_raising(exc_to_report):
    """A real Lithops ResponseFuture whose call status carries `exc_to_report` encoded exactly as
    Lithops' worker handler encodes it (`worker/handler.py` `_add_exception`), re-raised through
    the real client path (`ResponseFuture._raise_call_exception`). Returns (future, raised)."""
    # pylint: disable=import-outside-toplevel
    import sys
    import types

    from lithops.future import ResponseFuture
    from lithops.worker import handler

    class CallStatus:
        def __init__(self):
            self.status = {}

        def add(self, key, value):
            self.status[key] = value

    call_status = CallStatus()
    try:
        raise exc_to_report
    except RuntimeError:
        handler._add_exception(call_status)  # the worker's own encoding

    job = types.SimpleNamespace(
        job_id='M000',
        job_key='ex-M000',
        executor_id='ex',
        function_name='f',
        execution_timeout=60,
        runtime_name='python',
        runtime_memory=512,
    )
    storage_config = {'backend': 'localhost', 'localhost': {'storage_bucket': 'b'}}
    future = ResponseFuture('00000', job, {}, storage_config)
    future._call_status = {'type': '__end__', **call_status.status}
    hook = sys.excepthook
    try:
        with pytest.raises(RuntimeError) as raised:
            future._raise_call_exception(True)
    finally:
        sys.excepthook = hook  # _raise_call_exception installs its own hook
    return future, raised.value


def test_real_lithops_future_of_a_worker_death_is_recognised():
    """Pins the Lithops internals B2 relies on: if `_handler_exception`, `_exception` or the raised
    object change in a Lithops release, this fails instead of B2 silently doing nothing."""
    future, raised = _real_future_raising(RuntimeError('HANDLER', 'killed with SIGSEGV'))
    assert raised.args == ('killed with SIGSEGV',)  # the client dropped the marker
    assert executor_module._is_worker_process_death(raised, [future])


def test_real_lithops_future_of_a_plain_runtime_error_is_not_recognised():
    future, raised = _real_future_raising(RuntimeError('raised by the function itself'))
    assert not executor_module._is_worker_process_death(raised, [future])
