import pickle
from unittest.mock import patch

import numpy as np
import pandas as pd
import pytest
from lithops.storage.utils import StorageNoSuchKeyError, CloudObject

from sm.engine.annotation_lithops.io import serialize, deserialize
from sm.engine.annotation_lithops.moldb_pipeline import CentroidsCacheEntry
from sm.engine.annotation_lithops.annotation_job import _upload_moldbs_from_db


def test_roundtrip_numpy_pandas():
    obj = {'a': np.arange(5, dtype=np.float64), 'df': pd.DataFrame({'x': [1, 2]})}
    out = deserialize(serialize(obj))
    assert np.array_equal(out['a'], obj['a']) and out['df'].equals(obj['df'])


def test_deserialize_accepts_raw_pickle_payload():
    # deserialize() is now pure pickle.loads; a plain pickle payload (as opposed to something
    # serialize() itself would produce, e.g. a legacy pa.serialize buffer) must still load fine.
    assert deserialize(pickle.dumps([1, 2, 3])) == [1, 2, 3]


# Garbage that isn't a valid pickle stream. Includes a marker resembling a legacy
# pyarrow-serialized buffer's magic bytes, plus plain random bytes.
CORRUPT_PAYLOADS = [
    b'ARROW1\x00legacy-pyarrow-serialized-buffer-not-pickle',
    bytes(range(256)) * 4,
]


@pytest.mark.parametrize('corrupt_bytes', CORRUPT_PAYLOADS)
def test_deserialize_rejects_corrupt_payload(corrupt_bytes):
    with pytest.raises(Exception):
        deserialize(corrupt_bytes)


class _StubStorage:
    """Minimal stand-in for lithops.storage.Storage: returns fixed bytes for get_object."""

    def __init__(self, data=None, missing=False):
        self._data = data
        self._missing = missing

    def get_object(self, bucket, key):
        if self._missing:
            raise StorageNoSuchKeyError(bucket, key)
        return self._data


def _make_cache_entry(storage):
    entry = CentroidsCacheEntry.__new__(CentroidsCacheEntry)
    entry.storage = storage
    entry.bucket = 'test-bucket'
    entry.meta_key = 'test-prefix/meta'
    return entry


def test_centroids_cache_entry_load_returns_none_when_key_missing():
    entry = _make_cache_entry(_StubStorage(missing=True))

    assert entry.load() is None


def test_centroids_cache_entry_load_returns_cached_value_on_valid_payload():
    payload = serialize((['db_data'], ['peaks']))
    entry = _make_cache_entry(_StubStorage(data=payload))

    assert entry.load() == (['db_data'], ['peaks'])


class _StubMoldbStorage:
    """Minimal stand-in for lithops.storage.Storage supporting the calls
    _upload_moldbs_from_db makes: head_object, get_cloudobject (via load_cobj) and
    put_cloudobject (via save_cobj)."""

    backend = 'test-backend'

    def __init__(self, existing=None):
        # existing: optional {(bucket, key): raw_bytes} seed data, simulating a pre-existing cobj
        self._objects = dict(existing or {})

    def head_object(self, bucket, key):
        if (bucket, key) not in self._objects:
            raise StorageNoSuchKeyError(bucket, key)

    def get_cloudobject(self, cobj):
        return self._objects[(cobj.bucket, cobj.key)]

    def put_cloudobject(self, data, bucket, key):
        self._objects[(bucket, key)] = data
        return CloudObject(self.backend, bucket, key)


class _StubMoldbDB:
    """Minimal stand-in for sm.engine.db.DB, as used by _upload_moldbs_from_db."""

    def select(self, query, params):
        return [('H2O',), ('CO2',)]

    def select_one(self, query, params):
        return (False,)


def test_upload_moldbs_from_db_reuses_valid_existing_blob():
    # A valid existing moldb cobj must be reused as-is, without hitting the DB to regenerate it.
    bucket, prefix = 'moldb-bucket', 'moldb'
    sm_storage = {'moldb': (bucket, prefix)}
    existing_payload = serialize(['existing-formula'])
    storage = _StubMoldbStorage(existing={(bucket, f'{prefix}/1'): existing_payload})

    class _FailingDB:
        def select(self, query, params):
            raise AssertionError('should not query the DB for a valid, already-uploaded moldb')

        def select_one(self, query, params):
            return (False,)

    with (
        patch('sm.engine.annotation_lithops.annotation_job.molecular_db.find_by_id'),
        patch('sm.engine.annotation_lithops.annotation_job.DB', return_value=_FailingDB()),
    ):
        moldb_defs = _upload_moldbs_from_db([1], storage, sm_storage)

    assert len(moldb_defs) == 1
    cobject = moldb_defs[0]['cobj']
    assert deserialize(storage.get_cloudobject(cobject)) == ['existing-formula']
