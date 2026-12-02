"""The Lithops job-monitor thread does not outlive the job, as on Lithops 3.5.1.

On 3.5.1 the storage monitor thread ended once every future of the job was ready. On 3.9.0 it stays
alive (sleeping) after a successful `get_result()` until the executor is closed or the process
exits, so a long-lived daemon gathered one per Lithops executor per dataset. The engine's `Executor`
stops it after each attempt; 3.9.0 replaces a stopped monitor at the next `map`.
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


class JobMonitor:
    def __init__(self, log):
        self.log = log

    def stop(self):
        self.log.append('monitor.stop')


class LithopsExecutor:
    def __init__(self, failures=(), stop_raises=None):
        self.log = []
        self.failures = list(failures)
        self.config = {'lithops': {'mode': 'serverless'}}
        self.job_monitor = JobMonitor(self.log)
        if stop_raises is not None:

            def stop():
                self.log.append('monitor.stop')
                raise stop_raises

            self.job_monitor.stop = stop
        self.compute_handler = type('CH', (), {'clear': lambda self, *a, **k: None})()
        self.n_maps = 0
        self._func = self._args = None

    def map(self, func, args, runtime_memory=None, **kwargs):
        self.n_maps += 1
        self.log.append(f'map {self.n_maps}')
        self._func, self._args = func, args
        return Futures(Future(f'M{self.n_maps:03d}', i) for i in range(len(args)))

    def get_result(self, futures):
        self.log.append(f'get_result {self.n_maps}')
        if self.failures:
            raise self.failures.pop(0)
        return [self._func(*a) for a in self._args]

    def clean(self, **kwargs):
        self.log.append('clean')


def make_executor(monkeypatch, lithops_executor):
    monkeypatch.setattr(
        executor_module, 'generate_aws_executors', lambda cfg: {'aws_lambda': lithops_executor}
    )
    monkeypatch.setattr(executor_module, 'Storage', lambda cfg: FakeStorage())
    monkeypatch.setattr(executor_module, 'WATCHDOG_INTERVAL', 0.01)
    return Executor({'lithops': {'mode': 'hybrid'}})


def add_one(a):
    return a + 1


def test_monitor_is_stopped_after_each_successful_map_and_the_next_map_works(monkeypatch):
    lx = LithopsExecutor()
    ex = make_executor(monkeypatch, lx)
    assert ex.map(add_one, [(1,)]) == [2]
    assert ex.map(add_one, [(2,)]) == [3]
    assert lx.log == [
        'map 1',
        'get_result 1',
        'monitor.stop',
        'map 2',
        'get_result 2',
        'monitor.stop',
    ]


def test_monitor_is_stopped_after_a_failed_attempt_and_the_retry(monkeypatch):
    lx = LithopsExecutor(failures=[MemoryError('oom')])
    ex = make_executor(monkeypatch, lx)
    assert ex.map(add_one, [(1,)], runtime_memory=512) == [2]
    assert lx.log == [
        'map 1',
        'get_result 1',
        'clean',
        'monitor.stop',
        'map 2',
        'get_result 2',
        'monitor.stop',
    ]


def test_a_failing_monitor_stop_changes_nothing(monkeypatch):
    lx = LithopsExecutor(stop_raises=RuntimeError('cannot stop'))
    ex = make_executor(monkeypatch, lx)
    assert ex.map(add_one, [(1,)]) == [2]
    lx2 = LithopsExecutor(failures=[ValueError('boom')], stop_raises=RuntimeError('cannot stop'))
    ex2 = make_executor(monkeypatch, lx2)
    with pytest.raises(ValueError, match='boom'):
        ex2.map(add_one, [(1,)])


def test_map_raising_before_futures_exist_does_not_touch_the_monitor(monkeypatch):
    lx = LithopsExecutor()

    def broken_map(*a, **k):
        raise RuntimeError('serialization failed')

    lx.map = broken_map
    ex = make_executor(monkeypatch, lx)
    with pytest.raises(RuntimeError, match='serialization failed'):
        ex.map(add_one, [(1,)])
    assert 'monitor.stop' not in lx.log
