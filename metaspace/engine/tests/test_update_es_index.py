"""Where scripts/update_es_index.py writes when it rebuilds into the inactive index pair.

ESExporter writes to the indices named by the config keys `dataset_index` and `annotation_index`.
The rebuild must point those keys at the inactive pair, or every document goes through the
aliases into the live pair, which `--offline-reindex` then deletes.
"""

from copy import deepcopy
from unittest.mock import patch

import pytest

from scripts import update_es_index
from sm.engine.es_export import ESIndexManager

DS_ALIAS = 'rebuild_test_dataset'
ANN_ALIAS = 'rebuild_test_annotation'
ALL_INDICES = [f'{alias}-{side}' for alias in (DS_ALIAS, ANN_ALIAS) for side in ('yin', 'yang')]


@pytest.fixture()
def aliased_indices(sm_config):
    """A live `-yin` pair behind both aliases, as `manage_es_index create` leaves it."""
    es_config = {
        **deepcopy(sm_config['elasticsearch']),
        'dataset_index': DS_ALIAS,
        'annotation_index': ANN_ALIAS,
    }
    es_man = ESIndexManager(es_config)
    for index in ALL_INDICES:
        es_man.delete_index(index)
    es_man.create_dataset_index(f'{DS_ALIAS}-yin')
    es_man.create_annotation_index(f'{ANN_ALIAS}-yin')
    es_man.remap_alias(f'{DS_ALIAS}-yin', DS_ALIAS)
    es_man.remap_alias(f'{ANN_ALIAS}-yin', ANN_ALIAS)
    yield es_config
    for index in ALL_INDICES:
        es_man.delete_index(index)


def _write_one_doc_per_index(_ds_ids, es_exp):
    """Stands in for reindex_ds: writes where the exporter was configured to write."""
    es_exp._es.index(index=es_exp.dataset_index, id='ds1', document={'ds_id': 'ds1'})
    es_exp._es.index(index=es_exp.annotation_index, id='ds1_1', document={'ds_id': 'ds1'})


def _count(es, index):
    es.indices.refresh(index=index)
    return es.count(index=index)['count']


def test_offline_reindex_keeps_what_it_indexed(sm_config, test_db, es, aliased_indices):
    with patch.object(update_es_index, '_reindex_datasets', _write_one_doc_per_index):
        update_es_index._reindex_all({**sm_config, 'elasticsearch': aliased_indices})

    assert set(es.indices.get_alias(name=DS_ALIAS)) == {f'{DS_ALIAS}-yang'}
    assert set(es.indices.get_alias(name=ANN_ALIAS)) == {f'{ANN_ALIAS}-yang'}
    assert not es.indices.exists(index=f'{DS_ALIAS}-yin')
    assert not es.indices.exists(index=f'{ANN_ALIAS}-yin')
    assert _count(es, DS_ALIAS) == 1
    assert _count(es, ANN_ALIAS) == 1


def test_inactive_reindex_leaves_the_live_pair_alone(sm_config, test_db, es, aliased_indices):
    es_man = ESIndexManager(aliased_indices)
    es_man.create_dataset_index(f'{DS_ALIAS}-yang')
    es_man.create_annotation_index(f'{ANN_ALIAS}-yang')

    with (
        patch.object(update_es_index, '_reindex_datasets', _write_one_doc_per_index),
        patch.object(update_es_index.IsocalcWrapper, 'set_centroids_cache_enabled'),
    ):
        update_es_index.reindex_results(
            sm_config={**sm_config, 'elasticsearch': aliased_indices},
            ds_id='ds1',
            ds_mask=None,
            ds_file=None,
            use_inactive_index=True,
            offline_reindex=None,
            update_fields=None,
        )

    assert _count(es, f'{DS_ALIAS}-yang') == 1
    assert _count(es, f'{ANN_ALIAS}-yang') == 1
    assert _count(es, DS_ALIAS) == 0
    assert _count(es, ANN_ALIAS) == 0
