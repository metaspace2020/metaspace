"""The failed attempt's Lithops job is stopped and cleaned as on Lithops 3.5.1.

On 3.5.1 a failing ``get_result()`` ran ``compute_handler.clear(jobs, exception=e)`` and
``clean(clean_cloudobjects=False, force=True)`` inside Lithops' ``wait()``. Lithops 3.9.0 no longer
does either from ``get_result()``, so the engine's ``Executor`` does it for the attempt that failed.
"""

# pylint: disable=protected-access
import contextlib
import threading
import time
import types

import pytest

import sm.engine.annotation_lithops.executor as executor_module
from sm.engine.annotation_lithops.executor import Executor, LithopsStalledException
from sm.engine.errors import CostLimitError
from sm.engine.tests.annotation_lithops.fakes import FakeStorage
from sm.engine.utils.perf_profile import Profiler


class Future:
    def __init__(self, executor_id, job_id, call_id, error=False):
        self.executor_id = executor_id
        self.job_id = job_id
        self.call_id = call_id
        self.job_key = f'{executor_id}-{job_id}'
        self.error = error
        self.running = False
        self.activation_id = f'{job_id}-{call_id}'
        now = time.time()
        self.stats = {'worker_func_exec_time': 1.0, 'worker_peak_memory_end': 1024**2}
        self._call_status = {'worker_start_tstamp': now - 1, 'worker_end_tstamp': now}


class Futures(list):
    executor = None


class ComputeHandler:
    def __init__(self, log, name):
        self.log = log
        self.name = name
        self.clear_raises = None
        self.backend = types.SimpleNamespace(
            master=types.SimpleNamespace(public_ip='1.2.3.4', stop=lambda: None)
        )

    def clear(self, job_keys=None, exception=None):
        self.log.append((self.name, 'clear', set(job_keys), exception))
        if self.clear_raises is not None:
            raise self.clear_raises


class Invoker:
    def __init__(self, log, name, compute_handler):
        self.log = log
        self.name = name
        self.compute_handler = compute_handler

    def stop(self):
        self.log.append((self.name, 'invoker.stop'))


class LithopsExecutor:
    """Stands in for a Lithops executor: ``get_result`` raises ``failures[n]`` on map ``n``."""

    def __init__(self, log, name='aws_lambda', failures=None, standalone=False, hang=False):
        self.log = log
        self.name = name
        self.failures = list(failures or [])
        self.config = {'lithops': {'mode': 'standalone' if standalone else 'serverless'}}
        self.compute_handler = ComputeHandler(log, name)
        self.invoker = Invoker(log, name, self.compute_handler)
        self.job_monitor = types.SimpleNamespace(stop=lambda: None)  # B3 is tested elsewhere
        self.hang = hang
        self.release = threading.Event()
        self.n_maps = 0
        self.clean_raises = None
        self._func = None
        self._args = None

    def map(self, func, args, runtime_memory=None, **kwargs):
        self.n_maps += 1
        self._func, self._args = func, args
        self.log.append((self.name, 'map', runtime_memory))
        return Futures(Future(f'ex{self.name}', f'M{self.n_maps:03d}', i) for i in range(len(args)))

    def get_result(self, futures):
        if self.hang:
            self.release.wait(30)
            raise RuntimeError('released')
        failure = self.failures.pop(0) if self.failures else None
        if failure is not None:
            futures[0].error = True
            raise failure
        return [self._func(*a) for a in self._args]

    def clean(self, fs=None, cs=None, clean_cloudobjects=True, clean_fn=False, force=False):
        self.log.append((self.name, 'clean', tuple(fs), clean_cloudobjects, clean_fn, force, cs))
        if self.clean_raises is not None:
            raise self.clean_raises


class RecordingProfiler(Profiler):
    def __init__(self, log):
        self.log = log
        self.entries = []

    def record_entry(self, name, start=None, finish=None, **extra_data):
        self.log.append(('perf', name, extra_data.get('attempt'), 'error' in extra_data))
        self.entries.append(
            {
                k: extra_data.get(k)
                for k in ('attempt', 'runtime_memory', 'failed_activation_ids', 'request_ids')
            }
        )

    def add_extra_data(self, **extra_data):
        pass


def make_executor(monkeypatch, lithops_executors, ds_id='ds1', guard=True):
    storage = FakeStorage()
    monkeypatch.setattr(executor_module, 'generate_aws_executors', lambda cfg: lithops_executors)
    monkeypatch.setattr(executor_module, 'Storage', lambda cfg: storage)
    monkeypatch.setattr(executor_module, 'WATCHDOG_INTERVAL', 0.01)
    monkeypatch.setattr(executor_module, 'start_cancel_watcher', lambda *a, **k: None)
    log = next(iter(lithops_executors.values())).log
    config = {'lithops': {'mode': 'hybrid'}, 'max_cost_usd': 10 if guard else None}
    ex = Executor(config, perf=RecordingProfiler(log), ds_id=ds_id)
    if ex._cost_guard is not None:
        real_finish = ex._cost_guard.finish_attempt

        def finish_attempt(cost, failed=False, **kw):
            log.append(('finish_attempt', failed, cost > 0))
            ex.finish_records.append({'failed': failed, **kw})
            return real_finish(cost, failed=failed, **kw)

        ex.finish_records = []

        ex._cost_guard.finish_attempt = finish_attempt
    return ex


def add_one(a):
    return a + 1


def cleanups(log, name=None):
    return [e for e in log if e[1] in ('clear', 'clean') and (name is None or e[0] == name)]


def assert_cleaned_once(log, name, job_key, futures_job_id, exc):
    clears = [e for e in log if e[:2] == (name, 'clear')]
    cleans = [e for e in log if e[:2] == (name, 'clean')]
    assert clears == [(name, 'clear', {job_key}, exc)]
    assert len(cleans) == 1
    _, _, fs, clean_cloudobjects, clean_fn, force, cs = cleans[0]
    assert {f.job_id for f in fs} == {futures_job_id}
    assert (clean_cloudobjects, clean_fn, force, cs) == (False, False, True, None)
    # clear before clean, as in Lithops 3.5.1 wait()
    assert log.index(clears[0]) < log.index(cleans[0])


def test_retried_error_cleans_the_failed_attempt_only(monkeypatch):
    log = []
    exc = MemoryError('oom')
    lx = LithopsExecutor(log, failures=[exc])
    ex = make_executor(monkeypatch, {'aws_lambda': lx})
    assert ex.map(add_one, [(1,), (2,)], runtime_memory=512) == [2, 3]
    assert_cleaned_once(log, 'aws_lambda', 'exaws_lambda-M001', 'M001', exc)
    # the retry (M002) succeeded and is not cleaned by the engine
    assert [e[2] for e in log if e[1] == 'map'] == [512, 1024]


def test_cleanup_goes_to_the_executor_that_ran_the_failed_attempt(monkeypatch):
    log = []
    exc = MemoryError('oom')
    lam = LithopsExecutor(log, 'aws_lambda', failures=[exc])
    ec2 = LithopsExecutor(log, 'aws_ec2_32', standalone=True)
    mutex_held = []

    class FakeDBMutex:
        @contextlib.contextmanager
        def lock(self, name, timeout):
            mutex_held.append(True)
            try:
                yield
            finally:
                mutex_held.append(False)

    monkeypatch.setattr('sm.engine.utils.db_mutex.DBMutex', FakeDBMutex)
    monkeypatch.setattr(
        executor_module,
        'time',
        types.SimpleNamespace(time=time.time, monotonic=time.monotonic, sleep=lambda s: None),
    )
    ex = make_executor(monkeypatch, {'aws_lambda': lam, 'aws_ec2_32': ec2})
    assert ex.map(add_one, [(1,)], runtime_memory=8192) == [2]
    assert_cleaned_once(log, 'aws_lambda', 'exaws_lambda-M001', 'M001', exc)
    assert cleanups(log, 'aws_ec2_32') == []


def test_ec2_failed_attempt_is_stopped_while_the_vm_mutex_is_held(monkeypatch):
    log = []
    exc = ValueError('boom')
    ec2 = LithopsExecutor(log, 'aws_ec2_32', failures=[exc], standalone=True)
    events = []

    class FakeDBMutex:
        @contextlib.contextmanager
        def lock(self, name, timeout):
            events.append('acquired')
            try:
                yield
            finally:  # the real DBMutex releases on an exception too
                events.append(('released', len(cleanups(log))))

    monkeypatch.setattr('sm.engine.utils.db_mutex.DBMutex', FakeDBMutex)
    monkeypatch.setattr(
        executor_module,
        'time',
        types.SimpleNamespace(time=time.time, monotonic=time.monotonic, sleep=lambda s: None),
    )
    ex = make_executor(monkeypatch, {'aws_ec2_32': ec2})
    with pytest.raises(ValueError):
        ex.map(add_one, [(1,)], runtime_memory=16384)
    # both cleanup calls happened before the mutex was released
    assert events == ['acquired', ('released', 2)]


def test_success_is_not_cleaned_by_the_engine(monkeypatch):
    log = []
    ex = make_executor(monkeypatch, {'aws_lambda': LithopsExecutor(log)})
    assert ex.map(add_one, [(1,)]) == [2]
    assert cleanups(log) == []


@pytest.mark.parametrize(
    'exc, kwargs',
    [
        (ValueError('not retried'), {}),
        (MemoryError('over the limit'), {'max_memory': 256}),
    ],
    ids=['not-retried-type', 'retried-type-over-max-memory'],
)
def test_non_retried_failure_is_cleaned_and_the_original_error_propagates(monkeypatch, exc, kwargs):
    log = []
    ex = make_executor(monkeypatch, {'aws_lambda': LithopsExecutor(log, failures=[exc])})
    with pytest.raises(type(exc)) as raised:
        ex.map(add_one, [(1,)], runtime_memory=512, **kwargs)
    assert raised.value is exc
    assert_cleaned_once(log, 'aws_lambda', 'exaws_lambda-M001', 'M001', exc)


def test_map_raising_before_futures_exist_cleans_nothing(monkeypatch):
    log = []
    lx = LithopsExecutor(log)

    def broken_map(*a, **k):
        raise RuntimeError('serialization failed')

    lx.map = broken_map
    ex = make_executor(monkeypatch, {'aws_lambda': lx})
    with pytest.raises(RuntimeError, match='serialization failed'):
        ex.map(add_one, [(1,)])
    assert cleanups(log) == []


@pytest.mark.parametrize('failing', ['clear', 'clean'])
def test_failing_cleanup_does_not_stop_the_retry(monkeypatch, caplog, failing):
    log = []
    lx = LithopsExecutor(log, failures=[MemoryError('oom')])
    if failing == 'clear':
        lx.compute_handler.clear_raises = OSError('master unreachable')
    else:
        lx.clean_raises = OSError('cleaner failed')
    ex = make_executor(monkeypatch, {'aws_lambda': lx})
    with caplog.at_level('WARNING', logger='engine.lithops-wrapper'):
        assert ex.map(add_one, [(1,), (2,)], runtime_memory=512) == [2, 3]
    assert [e[2] for e in log if e[1] == 'map'] == [512, 1024]
    assert any('clean up the failed' in r.getMessage() for r in caplog.records)


def test_failing_cleanup_does_not_replace_the_original_error(monkeypatch):
    log = []
    exc = ValueError('not retried')
    lx = LithopsExecutor(log, failures=[exc])
    lx.compute_handler.clear_raises = OSError('master unreachable')
    ex = make_executor(monkeypatch, {'aws_lambda': lx})
    with pytest.raises(ValueError) as raised:
        ex.map(add_one, [(1,)])
    assert raised.value is exc


def _records_of_a_retried_run(monkeypatch, cleanup=True):
    log = []
    lx = LithopsExecutor(log, failures=[MemoryError('oom')])
    ex = make_executor(monkeypatch, {'aws_lambda': lx})
    if not cleanup:
        monkeypatch.setattr(executor_module, '_clean_up_failed_job', lambda *a: None)
    assert ex.map(add_one, [(1,), (2,)], runtime_memory=512) == [2, 3]
    finish = [
        {k: r.get(k) for k in ('failed', 'n_running', 'runtime_memory')} for r in ex.finish_records
    ]
    return log, ex._perf.entries, finish


def test_cleanup_runs_before_cost_and_perf_records_whose_values_are_unchanged(monkeypatch):
    log, perf, finish = _records_of_a_retried_run(monkeypatch)
    first_cleanup = log.index(cleanups(log)[0])
    first_finish = log.index(('finish_attempt', True, True))
    first_perf = log.index(('perf', 'add_one', 1, True))
    # in the attempt thread, inside Lithops-equivalent failure handling, as 3.5.1's wait() did
    assert first_cleanup < first_finish < first_perf
    assert perf[0] == {
        'attempt': 1,
        'runtime_memory': 512,
        'failed_activation_ids': ['M001-0'],
        'request_ids': ['M001-0', 'M001-1'],
    }
    assert finish == [
        {'failed': True, 'n_running': 0, 'runtime_memory': 512},
        {'failed': False, 'n_running': 0, 'runtime_memory': 1024},
    ]
    # the same records, field for field, as when the cleanup does not run at all
    _, perf_without, finish_without = _records_of_a_retried_run(monkeypatch, cleanup=False)
    assert (perf[0], finish) == (perf_without[0], finish_without)


def test_cost_trip_still_stops_the_invoker_and_cleans_exactly_once(monkeypatch):
    log = []
    lx = LithopsExecutor(log, hang=True)
    ex = make_executor(monkeypatch, {'aws_lambda': lx})
    real_check = ex._cost_guard.check

    def check(live_cost=0.0, now=None, force_sync=False):
        if force_sync:  # the pre-dispatch check passes; the first watchdog tick trips
            return real_check(live_cost, now=now, force_sync=True)
        raise CostLimitError(11.0, 10.0)

    ex._cost_guard.check = check
    try:
        with pytest.raises(CostLimitError):
            ex.map(add_one, [(1,)])
        assert (lx.name, 'invoker.stop') in log
    finally:
        lx.release.set()
    # After the release the attempt thread sees get_result raise, as Lithops' wait() would once the
    # cancel markers have stopped the calls, and cleans that job from the thread: exactly once.
    deadline = time.monotonic() + 5
    while not any(e[1] == 'clean' for e in log) and time.monotonic() < deadline:
        time.sleep(0.01)
    time.sleep(0.2)  # a second clean, if any, would land in this window
    assert len([e for e in log if e[1] == 'clear']) == 1
    assert len([e for e in log if e[1] == 'clean']) == 1


def test_stall_raises_without_cleaning_from_the_watchdog(monkeypatch):
    log = []
    lx = LithopsExecutor(log, hang=True)
    ex = make_executor(monkeypatch, {'aws_lambda': lx}, guard=False)
    ex._execution_timeout = 0.05
    try:
        with pytest.raises(LithopsStalledException):
            ex.map(add_one, [(1,)])
        # as on 3.5.1: nothing is cleared while Lithops' wait() has not raised
        assert cleanups(log) == []
    finally:
        lx.release.set()


def test_real_standalone_handler_sends_job_stop_for_the_failed_job_only():
    """Lithops' own StandaloneHandler.clear, with the request to the master stubbed."""
    # pylint: disable=import-outside-toplevel
    from lithops.standalone.standalone import StandaloneHandler
    from lithops.standalone.utils import StandaloneMode

    requests, backend_clears = [], []
    handler = object.__new__(StandaloneHandler)
    handler.jobs = ['exA-M001', 'exA-M000']  # M000: an earlier job the handler still tracks
    handler.exec_mode = StandaloneMode.CONSUME.value
    handler.backend = types.SimpleNamespace(clear=backend_clears.append)
    handler._make_request = lambda method, endpoint, data=None: requests.append(
        (method, endpoint, list(data))
    )
    cleaned = []
    lithops_executor = types.SimpleNamespace(
        compute_handler=handler, clean=lambda **kw: cleaned.append(kw)
    )
    futures = [Future('exA', 'M001', 0), Future('exA', 'M001', 1)]

    executor_module._clean_up_failed_job(lithops_executor, futures, MemoryError('oom'))

    assert requests == [('POST', 'job/stop', ['exA-M001'])]
    assert handler.jobs == ['exA-M000']
    assert backend_clears == []  # another job is still tracked: workers are left alone
    assert cleaned == [{'fs': futures, 'clean_cloudobjects': False, 'force': True}]
