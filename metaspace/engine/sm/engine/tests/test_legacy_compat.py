"""Pins for data written by the Python 3.8 engine stack.

Production is upgraded in place, so what the old stack stored must keep working:

* Lithops cache blobs written through the removed ``pa.serialize`` (Arrow framing) cannot be read
  any more. Nothing detects them: the upgraded engine keeps its caches under their own storage key
  prefix (``sm_lithops_s3_key_prefix``), so it never meets them. A cache blob that fails to load is
  an error, never a cache miss and never half-read data handed to a later stage.
* S3 image keys and diagnostic strings built from ``(str, Enum)`` members must keep rendering the
  member's value. Python 3.11 changed ``format()`` of such members to ``ClassName.MEMBER``.

The expected strings below are literals on purpose: they are what is already stored in S3 and
Postgres, so they must not be derived from the code under test.
"""

import pickle
from typing import List
from unittest.mock import patch

import psycopg2.extensions
import pytest
from lithops.storage.utils import CloudObject

from sm.engine.annotation import diagnostics
from sm.engine.annotation.diagnostics import (
    DiagnosticImageFormat,
    DiagnosticImageKey,
    DiagnosticType,
)
from sm.engine.annotation_lithops.annotation_job import _upload_moldbs_from_db
from sm.engine.annotation_lithops.build_moldb import InputMolDb
from sm.engine.annotation_lithops.cache import PipelineCacher, use_pipeline_cache
from sm.engine.annotation_lithops.io import (
    load_cobj,
    save_cobj,
    serialize,
)
from sm.engine.annotation_lithops.moldb_pipeline import CentroidsCacheEntry, get_moldb_centroids
from sm.engine.db import DB
from sm.engine.image_storage import ImageStorage, ImageType
from sm.engine.utils.numpy_json_encoder import numpy_json_dumps
from tests.conftest import executor, sm_config, ds_config, test_db, empty_test_db
from tests.utils import create_test_molecular_db


class _StageOwner:
    """Minimal owner of a cached pipeline stage, shaped like Pipeline."""

    def __init__(self, cacher: PipelineCacher, calls: List[str]):
        self.cacher = cacher
        # Kept outside the instance's own attributes, which the cache records
        self._calls = calls

    @use_pipeline_cache
    def stage(self):
        self._calls.append('stage')
        self.stage_output = ['fresh']
        return 'fresh-result'


def _truncated_new_blob(obj) -> bytes:
    """A blob the current serialize() wrote (protocol 5), cut in half: starts like a pickle, then
    fails to load."""
    blob = serialize(obj)
    assert blob[:1] == b'\x80'
    return blob[: len(blob) // 2]


def _assert_unpickling_error(exc_info):
    assert isinstance(exc_info.value, pickle.UnpicklingError)


def _moldb_with_two_molecules():
    moldb = create_test_molecular_db()
    DB().insert(
        'INSERT INTO molecule (mol_id, mol_name, formula, moldb_id) VALUES (%s, %s, %s, %s)',
        rows=[('M1', 'water', 'H2O', moldb.id), ('M2', 'carbon dioxide', 'CO2', moldb.id)],
    )
    return moldb


@pytest.mark.parametrize(
    'seam', ['use_pipeline_cache', 'CentroidsCacheEntry.load', '_upload_moldbs_from_db']
)
def test_truncated_new_blob_is_an_error_not_a_miss(seam, request, executor, sm_config, ds_config):
    storage = executor.storage
    sm_storage = sm_config['lithops']['sm_storage']
    if seam == 'use_pipeline_cache':
        cacher = PipelineCacher(storage, 'legacy-compat-truncated', sm_config['lithops'])
        blob = _truncated_new_blob(({'stage_output': ['cached']}, 'cached-result'))
        storage.put_object(cacher.bucket, cacher.resolve_key('stage'), blob)
        calls: List[str] = []
        with pytest.raises(pickle.UnpicklingError) as exc_info:
            _StageOwner(cacher, calls).stage()
        _assert_unpickling_error(exc_info)
        assert calls == [], 'the stage must not be recomputed over a broken entry'
        assert storage.get_object(cacher.bucket, cacher.resolve_key('stage')) == blob
    elif seam == 'CentroidsCacheEntry.load':
        moldbs: List[InputMolDb] = [
            {'id': 0, 'targeted': False, 'cobj': save_cobj(storage, ['H2O', 'CO2'])}
        ]
        entry = CentroidsCacheEntry(executor, sm_storage, ds_config, moldbs)
        cobj = CloudObject(storage.backend, entry.bucket, f'{entry.prefix}/peaks/000000')
        blob = _truncated_new_blob(([cobj], [cobj]))
        storage.put_object(entry.bucket, entry.meta_key, blob)
        with patch('sm.engine.annotation_lithops.moldb_pipeline.build_moldb') as build_mock:
            with pytest.raises(pickle.UnpicklingError) as exc_info:
                get_moldb_centroids(executor, sm_storage, ds_config, moldbs, use_db_mutex=False)
        _assert_unpickling_error(exc_info)
        assert build_mock.call_count == 0, 'centroids must not be rebuilt over a broken entry'
        assert storage.get_object(entry.bucket, entry.meta_key) == blob
    else:
        request.getfixturevalue('test_db')
        moldb = _moldb_with_two_molecules()
        bucket, prefix = sm_storage['moldb']
        key = f'{prefix}/{moldb.id}'
        blob = _truncated_new_blob(['H2O', 'CO2'])
        storage.put_object(bucket, key, blob)
        # The existing blob is reused (no re-upload); the error surfaces where it is loaded
        # (build_moldb).
        moldb_defs = _upload_moldbs_from_db([moldb.id], storage, sm_storage)
        assert storage.get_object(bucket, key) == blob
        with pytest.raises(pickle.UnpicklingError) as exc_info:
            load_cobj(storage, moldb_defs[0]['cobj'])
        _assert_unpickling_error(exc_info)


# Values as defined in sm/engine/image_storage.py on master; these are the S3 key prefixes of
# every image already stored.
IMAGE_TYPE_VALUES = {
    'ISO': 'iso',
    'OPTICAL': 'optical',
    'RAW': 'raw_optical',
    'THUMB': 'thumb',
    'DIAG': 'diag',
}


def test_image_keys_are_literal():
    assert {member.name: member.value for member in ImageType} == IMAGE_TYPE_VALUES

    assert ImageStorage._make_key(ImageStorage.ISO, 'ds1', 'img1') == 'iso/ds1/img1'
    assert ImageStorage._make_key(ImageType.ISO, 'ds1', 'img1') == 'iso/ds1/img1'
    assert ImageStorage._make_key(ImageType.OPTICAL, 'ds1', 'img1') == 'optical/ds1/img1'
    assert ImageStorage._make_key(ImageType.RAW, 'ds1', 'img1') == 'raw_optical/ds1/img1'
    assert ImageStorage._make_key(ImageType.THUMB, 'ds1', 'img1') == 'thumb/ds1/img1'
    assert ImageStorage._make_key(ImageType.DIAG, 'ds1', 'img1') == 'diag/ds1/img1'
    # A plain string type keeps working as before
    assert ImageStorage._make_key('iso', 'ds1', 'img1') == 'iso/ds1/img1'

    # The URLs stored in Postgres and Elasticsearch are built from the same key
    storage = ImageStorage.__new__(ImageStorage)
    with (
        patch.object(storage, 's3_client', create=True) as s3_client,
        patch.object(storage, 'bucket', create=True) as bucket,
        patch.object(storage, 'raw_img_bucket', create=True) as raw_bucket,
    ):
        s3_client.meta.endpoint_url = 'http://storage:9000'
        bucket.name = 'sm-ion-images'
        raw_bucket.name = 'sm-raw-optical-images'
        assert (
            storage.get_image_url(ImageType.ISO, 'ds1', 'img1')
            == 'http://storage:9000/sm-ion-images/iso/ds1/img1'
        )
        assert (
            storage.get_image_url(ImageType.DIAG, 'ds1', 'img1')
            == 'http://storage:9000/sm-ion-images/diag/ds1/img1'
        )
        assert (
            storage.get_image_url(ImageType.RAW, 'ds1', 'img1')
            == 'http://storage:9000/sm-raw-optical-images/raw_optical/ds1/img1'
        )


# Values as defined in sm/engine/annotation/diagnostics.py on master; these are stored in
# public.dataset_diagnostic (type column, images JSON) and read by graphql.
DIAGNOSTIC_TYPE_VALUES = {
    'TIC': 'TIC',
    'RMS': 'RMS',
    'MEDIAN': 'MEDIAN',
    'IMZML_METADATA': 'IMZML_METADATA',
    'FDR_RESULTS': 'FDR_RESULTS',
    'SEGMENTATION': 'SEGMENTATION',
}
DIAGNOSTIC_IMAGE_KEY_VALUES = {
    'TIC': 'TIC',
    'RMS': 'RMS',
    'MEDIAN': 'MEDIAN',
    'MASK': 'MASK',
    'DECOY_MAP_DF': 'DECOY_MAP_DF',
    'FORMULA_MAP_DF': 'FORMULA_MAP_DF',
    'METRICS_DF': 'METRICS_DF',
    'LABEL_MAP': 'LABEL_MAP',
}
DIAGNOSTIC_IMAGE_FORMAT_VALUES = {
    'PNG': 'PNG',
    'NPY': 'NPY',
    'JSON': 'JSON',
    'PARQUET': 'PARQUET',
}


def _failing_diagnostic():
    raise RuntimeError('boom')


def test_diagnostic_enums_format_as_values():
    assert {m.name: m.value for m in DiagnosticType} == DIAGNOSTIC_TYPE_VALUES
    assert {m.name: m.value for m in DiagnosticImageKey} == DIAGNOSTIC_IMAGE_KEY_VALUES
    assert {m.name: m.value for m in DiagnosticImageFormat} == DIAGNOSTIC_IMAGE_FORMAT_VALUES

    for name, literal in DIAGNOSTIC_TYPE_VALUES.items():
        member = DiagnosticType[name]
        # The log line built by _run_diagnostic_fn
        with patch.object(diagnostics, 'logger') as logger_mock:
            result = diagnostics._run_diagnostic_fn('ds1', member, _failing_diagnostic)
        assert logger_mock.exception.call_args[0][0] == (
            f'Exception generating {literal} diagnostic after 3 attempts'
        )
        # The value written to dataset_diagnostic.type by add_diagnostics
        assert psycopg2.extensions.adapt(result['type']).getquoted() == f"'{literal}'".encode()

    for name, literal in DIAGNOSTIC_IMAGE_KEY_VALUES.items():
        # dataset_diagnostic.images is stored as JSON
        image = {'key': DiagnosticImageKey[name]}
        assert numpy_json_dumps(image) == f'{{"key": "{literal}"}}'

    for name, literal in DIAGNOSTIC_IMAGE_FORMAT_VALUES.items():
        image = {'format': DiagnosticImageFormat[name]}
        assert numpy_json_dumps(image) == f'{{"format": "{literal}"}}'

    # The error raised for a format save_diagnostic_image cannot write
    with pytest.raises(ValueError) as exc_info:
        diagnostics.save_diagnostic_image(
            'ds1', None, key=DiagnosticImageKey.TIC, fmt=DiagnosticImageFormat.PNG
        )
    assert str(exc_info.value) == 'Unknown format: PNG'
