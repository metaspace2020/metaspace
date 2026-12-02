"""Unit tests for the bounded CloudWatch wait and the cost calculation in ``cloudwatch``.

CloudWatch is replaced by a scripted fake client and ``cloudwatch.time`` by a fake clock, so no
test sleeps for real. The fake clock refuses to run past one fake day: a wait loop without a bound
fails the test instead of hanging it.
"""

import logging
from datetime import datetime

import pytest

from sm.engine.annotation_lithops.cost_cap import ec2_cost, lambda_cost
from sm.engine.postprocessing import cloudwatch
from sm.engine.postprocessing.cloudwatch import calc_costs, get_cloudwatch_logs

START = datetime(2026, 1, 1, 12, 0, 0)
FINISH = datetime(2026, 1, 1, 12, 1, 0)
LOG_GROUPS = ['/aws/lambda/test']
HANG_LIMIT_SEC = 24 * 3600
QUERY_WAIT_SEC = 3  # get_raw_cloudwatch_logs sleeps this long before reading a query's results
# FINISH - START is 1 minute, plus the 15 minute extension: two 10 minute query windows per poll
WINDOWS_PER_POLL = 2


class FakeClock:
    """Stands in for the ``time`` module inside ``cloudwatch``: sleeping only advances ``now``."""

    def __init__(self):
        self.now = 0.0
        self.sleeps = []

    def monotonic(self):
        return self.now

    def sleep(self, secs):
        self.sleeps.append(secs)
        self.now += secs
        if self.now > HANG_LIMIT_SEC:
            raise AssertionError(f'still waiting for CloudWatch after {self.now:.0f} fake seconds')

    def poll_sleeps(self):
        """Sleeps between polls, i.e. without the waits for a running Insights query."""
        return [s for s in self.sleeps if s != QUERY_WAIT_SEC]


class FakeCloudWatchClient:
    """Answers Insights queries; poll ``n`` returns REPORT records for ``polls[n]``.

    One poll is one call of ``get_raw_cloudwatch_logs``, which issues one query per query window;
    the records are returned by the first window's query.
    """

    def __init__(self, polls):
        self.polls = polls
        self.queries = 0

    def start_query(self, **_kwargs):
        self.queries += 1
        return {'queryId': str(self.queries)}

    def get_query_results(self, queryId):  # pylint: disable=invalid-name
        query_idx = int(queryId) - 1
        poll_idx = query_idx // WINDOWS_PER_POLL
        first_window = query_idx % WINDOWS_PER_POLL == 0
        request_ids = self.polls[min(poll_idx, len(self.polls) - 1)] if first_window else []
        results = [_report_record(r_id) for r_id in request_ids]
        return {
            'status': 'Complete',
            'statistics': {'recordsMatched': len(results)},
            'results': results,
        }


def _report_record(request_id, billed_ms=100):
    message = (
        f'REPORT RequestId: {request_id}\tDuration: {billed_ms}.00 ms\t'
        f'Billed Duration: {billed_ms} ms\tMemory Size: 512 MB\tMax Memory Used: 50 MB'
    )
    return [
        {'field': '@timestamp', 'value': '2026-01-01 12:00:30.000'},
        {'field': '@message', 'value': message},
    ]


@pytest.fixture
def clock(monkeypatch):
    fake = FakeClock()
    monkeypatch.setattr(cloudwatch, 'time', fake)
    return fake


def _run(polls, request_ids):
    client = FakeCloudWatchClient(polls)
    response = get_cloudwatch_logs(client, LOG_GROUPS, START, FINISH, request_ids)
    found = set(cloudwatch.extract_data_from_cloudwatch_logs(response).keys())
    return found, client


def test_returns_without_waiting_when_all_records_are_present(clock):
    found, client = _run([['a', 'b']], {'a', 'b'})

    assert found == {'a', 'b'}
    assert clock.poll_sleeps() == []
    assert client.queries == WINDOWS_PER_POLL


def test_keeps_polling_while_records_are_still_arriving(clock):
    found, _ = _run([[], ['a'], ['a', 'b']], {'a', 'b'})

    assert found == {'a', 'b'}
    assert clock.poll_sleeps() == [cloudwatch.CLOUDWATCH_POLL_INTERVAL_SEC] * 2


def test_log_group_that_never_returns_the_request_ids_gives_up(clock, caplog):
    with caplog.at_level(logging.WARNING, logger='engine'):
        found, _ = _run([[]], {'a', 'b'})

    assert found == set()
    assert len(clock.poll_sleeps()) == cloudwatch.CLOUDWATCH_MAX_EMPTY_POLLS - 1
    assert clock.now < cloudwatch.CLOUDWATCH_WAIT_TIMEOUT_SEC
    assert 'No CloudWatch records' in caplog.text
    assert LOG_GROUPS[0] in caplog.text


def test_stops_at_the_timeout_when_some_records_never_arrive(clock, caplog, monkeypatch):
    monkeypatch.setattr(cloudwatch, 'CLOUDWATCH_WAIT_TIMEOUT_SEC', 120)
    monkeypatch.setattr(cloudwatch, 'CLOUDWATCH_POLL_INTERVAL_SEC', 30)

    with caplog.at_level(logging.WARNING, logger='engine'):
        found, _ = _run([['a']], {'a', 'b'})

    assert found == {'a'}
    # it stops at the first poll that ends after the deadline
    assert 120 <= clock.now < 120 + 30 + QUERY_WAIT_SEC * WINDOWS_PER_POLL
    assert set(clock.poll_sleeps()) == {30}
    assert 'Timed out' in caplog.text
    assert "'b'" in caplog.text


def test_max_empty_polls_can_be_shortened(clock, monkeypatch):
    monkeypatch.setattr(cloudwatch, 'CLOUDWATCH_MAX_EMPTY_POLLS', 1)

    found, _ = _run([[]], {'a'})

    assert found == set()
    assert clock.poll_sleeps() == []


def test_no_lambda_runs_returns_without_waiting(clock):
    found, _ = _run([[]], set())

    assert found == set()
    assert clock.poll_sleeps() == []


def _lambda_entry(request_ids, runtime_memory=1024, num_actions=None):
    extra_data = {'runtime_memory': runtime_memory, 'request_ids': request_ids}
    if num_actions is not None:
        extra_data['num_actions'] = num_actions
    return {'id': 1, 'name': 'step', 'start': START, 'finish': FINISH, 'extra_data': extra_data}


def test_calc_costs_normal_path_is_unchanged():
    ec2_entry = {
        'id': 2,
        'name': 'ec2 step',
        'start': START,
        'finish': FINISH,
        'extra_data': {'runtime_memory': 32768, 'request_ids': []},
    }
    entries = [_lambda_entry(['a', 'b'], runtime_memory=2048, num_actions=3), ec2_entry]
    stats = {'a': {'duration_billed': 2.0}, 'b': {'duration_billed': 0.5}}

    costs = calc_costs(entries, stats)

    assert costs == {
        1: round(lambda_cost((2.0 + 0.5) * 2048 / 1024, 3), 8),
        2: round(ec2_cost(32768, 60.0), 8),
    }


def test_calc_costs_missing_record_costs_zero_with_a_warning(caplog):
    entries = [_lambda_entry(['a', 'missing'])]
    stats = {'a': {'duration_billed': 2.0}}

    with caplog.at_level(logging.WARNING, logger='engine'):
        costs = calc_costs(entries, stats)

    # the missing run adds no GB-seconds; the invocation count comes from the perf profile
    assert costs == {1: round(lambda_cost(2.0 * 1024 / 1024, 2), 8)}
    assert 'missing' in caplog.text
    assert 'costed as 0' in caplog.text


def test_calc_costs_when_no_record_was_found_at_all(caplog):
    entries = [_lambda_entry(['a', 'b'])]

    with caplog.at_level(logging.WARNING, logger='engine'):
        costs = calc_costs(entries, {})

    assert costs == {1: round(lambda_cost(0, 2), 8)}
    assert 'no CloudWatch record for 2 run(s)' in caplog.text
