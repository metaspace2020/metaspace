// Elasticsearch must be mocked before importing any other graphql code (same pattern as Dataset.spec.ts): the suite's
// setup file replaces the client for every spec and CI has no Elasticsearch. Only the search response is faked; the
// query building in esConnector (including the visibility filter) runs for real. Postgres is the real `sm_test`.
class MockElasticSearchClient {
  static search = jest.fn()
  search = MockElasticSearchClient.search
}
jest.doMock('@elastic/elasticsearch', () => ({ Client: MockElasticSearchClient }))

import * as _smApiDatasets from '../../../utils/smApi/datasets'
import config from '../../../utils/config'
import logger from '../../../utils/logger'
import {
  adminContext, adminUser,
  doQuery, onAfterAll, onAfterEach, onBeforeAll, onBeforeEach,
  setupTestUsers, testEntityManager,
  userContext,
} from '../../../tests/graphqlTestEnvironment'
import { createTestDataset, createTestMolecularDB, createTestUser } from '../../../tests/testDataCreation'
import { getContextForTest } from '../../../getContext'
import DatasetResolvers from './Dataset'

const mockSmApiDatasets = _smApiDatasets as jest.Mocked<typeof _smApiDatasets>

// Every naive `job.finish` below is written in UTC wall-clock time: beforeEach pins the session's TimeZone to UTC,
// so the expected results do not depend on the server default (US/Pacific in the dev stack, UTC in CI).
const CUTOFF = '2026-06-01T07:00:00Z'
const DOCS_URL = 'https://example.org/engine-update'
const BEFORE_CUTOFF = '2026-06-01 06:00:00'
const AFTER_CUTOFF = '2026-06-01 08:00:00'

const datasetQuery = 'query ($id: String!) { dataset(id: $id) { id reprocessNotice { docsUrl } } }'
const allDatasetsQuery = 'query { allDatasets(limit: 10) { id reprocessNotice { docsUrl } } }'

const esHit = (dsId: string, source: Record<string, any> = {}) => ({
  _id: dsId,
  _source: { ds_id: dsId, ds_status: 'FINISHED', ds_is_public: true, ...source },
})
const esReturns = (...hits: any[]) => {
  MockElasticSearchClient.search.mockResolvedValue({ hits: { hits, total: { value: hits.length } } })
}

const jobQueries = (spy: jest.SpyInstance) =>
  spy.mock.calls.filter(([sql]) => typeof sql === 'string' && /public\.job\b/.test(sql))

describe('Dataset.reprocessNotice', () => {
  let originalNotice: any
  let moldbId: number

  const insertJob = async(dsId: string, status: string | null, finish: string | null) => {
    await testEntityManager.query(
      'INSERT INTO public.job (moldb_id, ds_id, status, start, finish) VALUES ($1, $2, $3, $4::timestamp, $5)',
      [moldbId, dsId, status, '2026-01-01 00:00:00', finish])
  }
  const notice = async(dsId: string, context = adminContext) =>
    (await doQuery(datasetQuery, { id: dsId }, { context })).reprocessNotice

  beforeAll(async() => {
    await onBeforeAll()
    originalNotice = (config as any).reprocess_notice
  })
  afterAll(onAfterAll)
  beforeEach(async() => {
    await onBeforeEach()
    await setupTestUsers()
    await testEntityManager.query("SET LOCAL TIME ZONE 'UTC'")
    moldbId = (await createTestMolecularDB({ name: 'HMDB', isPublic: true })).id;
    (config as any).reprocess_notice = { cutoff: CUTOFF, docs_url: DOCS_URL }
    MockElasticSearchClient.search.mockReset()
  })
  afterEach(async() => {
    (config as any).reprocess_notice = originalNotice
    jest.restoreAllMocks()
    await onAfterEach()
  })

  it('is off in the default and test configuration', () => {
    expect(originalNotice).toEqual({ cutoff: null, docs_url: null })
  })

  describe('affected', () => {
    it('returns the docs link when the latest FINISHED job finished before the cutoff', async() => {
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', '2026-05-01 00:00:00')
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      esReturns(esHit(ds.id))

      expect(await notice(ds.id)).toEqual({ docsUrl: DOCS_URL })
    })

    it('returns a notice with a null docsUrl when no docs URL is configured', async() => {
      (config as any).reprocess_notice = { cutoff: CUTOFF, docs_url: '' }
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      esReturns(esHit(ds.id))

      expect(await notice(ds.id)).toEqual({ docsUrl: null })
    })

    it('is not cleared by a FAILED or RUNNING job after the cutoff', async() => {
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      await insertJob(ds.id, 'FAILED', AFTER_CUTOFF)
      await insertJob(ds.id, 'RUNNING', null)
      esReturns(esHit(ds.id))

      expect(await notice(ds.id)).toEqual({ docsUrl: DOCS_URL })
    })

    it('is not cleared by a metadata-only updateDataset', async() => {
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      esReturns(esHit(ds.id, { ds_submitter_id: ds.userId }))

      await doQuery('mutation ($id: String!) { updateDataset(id: $id, input: { name: "renamed" }) }',
        { id: ds.id }, { context: userContext })

      // The edit went through the metadata-only path, not a reprocess
      expect(mockSmApiDatasets.smApiUpdateDataset)
        .toHaveBeenCalledWith(ds.id, expect.objectContaining({ name: 'renamed' }), expect.anything())
      expect(mockSmApiDatasets.smApiDatasetRequest).not.toHaveBeenCalledWith(
        expect.stringContaining('/add'), expect.anything())
      expect(await notice(ds.id)).toEqual({ docsUrl: DOCS_URL })
    })

    it('is not cleared by a newer status update time in Postgres or a re-indexed ES document', async() => {
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      esReturns(esHit(ds.id, { ds_status_update_dt: '2026-05-01T00:00:00' }))
      expect(await notice(ds.id)).toEqual({ docsUrl: DOCS_URL })

      await testEntityManager.query(
        'UPDATE public.dataset SET status_update_dt = $2::timestamp WHERE id = $1', [ds.id, AFTER_CUTOFF])
      esReturns(esHit(ds.id, { ds_status_update_dt: '2026-06-01T08:00:00', ds_upload_dt: '2026-06-01T08:00:00' }))

      expect(await notice(ds.id)).toEqual({ docsUrl: DOCS_URL })
    })
  })

  describe('not affected', () => {
    it('returns null when the latest FINISHED job finished after the cutoff', async() => {
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      await insertJob(ds.id, 'FINISHED', AFTER_CUTOFF)
      esReturns(esHit(ds.id))

      expect(await notice(ds.id)).toBeNull()
    })

    it('returns null when the dataset has no FINISHED job', async() => {
      const ds = await createTestDataset()
      const neverRun = await createTestDataset()
      await insertJob(ds.id, 'FAILED', BEFORE_CUTOFF)
      await insertJob(ds.id, 'RUNNING', null)
      esReturns(esHit(ds.id))
      expect(await notice(ds.id)).toBeNull()

      esReturns(esHit(neverRun.id))
      expect(await notice(neverRun.id)).toBeNull()
    })

    it.each([
      ['null', null],
      ['an empty string', ''],
      ['whitespace', '  '],
    ])('returns null without querying when the cutoff is %s', async(_label, cutoff) => {
      (config as any).reprocess_notice = { cutoff, docs_url: DOCS_URL }
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      esReturns(esHit(ds.id))
      const warn = jest.spyOn(logger, 'warn')
      const querySpy = jest.spyOn(testEntityManager, 'query')

      expect(await notice(ds.id)).toBeNull()
      expect(querySpy).not.toHaveBeenCalled()
      expect(warn).not.toHaveBeenCalled()
    })

    it.each([
      ['not a date', 'next tuesday'],
      ['a date without a UTC offset', '2026-06-01T07:00:00'],
    ])('treats a cutoff that is %s as off and warns once', async(_label, cutoff) => {
      (config as any).reprocess_notice = { cutoff, docs_url: DOCS_URL }
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      esReturns(esHit(ds.id))
      const warn = jest.spyOn(logger, 'warn')
      const querySpy = jest.spyOn(testEntityManager, 'query')

      expect(await notice(ds.id)).toBeNull()
      expect(await notice(ds.id)).toBeNull()
      expect(jobQueries(querySpy)).toHaveLength(0)
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn.mock.calls[0][0]).toContain('reprocess_notice.cutoff')
    })
  })

  describe('time zones', () => {
    // 2026-06-01T12:00:00+05:00 is 07:00 UTC. A job that finished at 08:00 UTC is after it: if the offset were
    // dropped (cutoff read as 12:00 wall clock) the job would look earlier and the dataset would be affected.
    it('honours an explicit non-zero offset in the cutoff', async() => {
      (config as any).reprocess_notice = { cutoff: '2026-06-01T12:00:00+05:00', docs_url: DOCS_URL }
      const after = await createTestDataset()
      const before = await createTestDataset()
      await insertJob(after.id, 'FINISHED', AFTER_CUTOFF)
      await insertJob(before.id, 'FINISHED', BEFORE_CUTOFF)

      esReturns(esHit(after.id))
      expect(await notice(after.id)).toBeNull()
      esReturns(esHit(before.id))
      expect(await notice(before.id)).toEqual({ docsUrl: DOCS_URL })
    })

    // The engine writes job.finish as naive local wall-clock time; the comparison reads it in the session's zone.
    // 01:00 in Los Angeles (PDT, UTC-7) on 2026-06-01 is 08:00 UTC, after a 07:00 UTC cutoff. Read as UTC, it
    // would be before the cutoff.
    it('reads naive job.finish values in the database session time zone', async() => {
      await testEntityManager.query("SET LOCAL TIME ZONE 'America/Los_Angeles'")
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', '2026-06-01 01:00:00')
      esReturns(esHit(ds.id))

      expect(await notice(ds.id)).toBeNull()

      await testEntityManager.query('UPDATE public.job SET finish = $2::timestamp WHERE ds_id = $1',
        [ds.id, '2026-05-31 23:00:00'])
      expect(await notice(ds.id)).toEqual({ docsUrl: DOCS_URL })
    })
  })

  describe('list pages and visibility', () => {
    it('issues one job query for a page of datasets, and none without a cutoff', async() => {
      const affected = await createTestDataset()
      const finishedAfter = await createTestDataset()
      const neverRun = await createTestDataset()
      await insertJob(affected.id, 'FINISHED', BEFORE_CUTOFF)
      await insertJob(finishedAfter.id, 'FINISHED', AFTER_CUTOFF)
      esReturns(esHit(affected.id), esHit(finishedAfter.id), esHit(neverRun.id))
      const querySpy = jest.spyOn(testEntityManager, 'query')

      const page = await doQuery(allDatasetsQuery, {}, { context: adminContext })

      expect(page.map((ds: any) => [ds.id, ds.reprocessNotice])).toEqual([
        [affected.id, { docsUrl: DOCS_URL }],
        [finishedAfter.id, null],
        [neverRun.id, null],
      ])
      expect(jobQueries(querySpy)).toHaveLength(1)

      querySpy.mockClear();
      (config as any).reprocess_notice = { cutoff: null, docs_url: null }
      const pageOff = await doQuery(allDatasetsQuery, {}, { context: adminContext })
      expect(pageOff.map((ds: any) => ds.reprocessNotice)).toEqual([null, null, null])
      expect(jobQueries(querySpy)).toHaveLength(0)
    })

    it('batches a dataset that appears twice on one page into the same single query', async() => {
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      esReturns(esHit(ds.id), esHit(ds.id))
      const querySpy = jest.spyOn(testEntityManager, 'query')

      const page = await doQuery(allDatasetsQuery, {}, { context: adminContext })

      expect(page.map((row: any) => row.reprocessNotice)).toEqual([{ docsUrl: DOCS_URL }, { docsUrl: DOCS_URL }])
      expect(jobQueries(querySpy)).toHaveLength(1)
    })

    // A `datasetStatusUpdated` subscription keeps one context for its whole life (server.js onOperation), so the
    // field must be re-read on every push: a dataset reprocessed during the subscription is no longer affected.
    it('re-reads the jobs on every resolution within one long-lived context', async() => {
      const ds = await createTestDataset()
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      const context = getContextForTest(adminUser, testEntityManager)
      const resolve = () => (DatasetResolvers as any).reprocessNotice(esHit(ds.id), {}, context)

      expect(await resolve()).toEqual({ docsUrl: DOCS_URL })
      await insertJob(ds.id, 'FINISHED', AFTER_CUTOFF)
      expect(await resolve()).toBeNull()
    })

    it('is only reachable through the dataset visibility filter', async() => {
      const owner = await createTestUser()
      const ds = await createTestDataset({ userId: owner.id }, { isPublic: false })
      await insertJob(ds.id, 'FINISHED', BEFORE_CUTOFF)
      // Elasticsearch applies the filter and returns nothing for a user who cannot see the private dataset
      esReturns()
      const querySpy = jest.spyOn(testEntityManager, 'query')

      expect(await doQuery(datasetQuery, { id: ds.id }, { context: userContext })).toBeNull()

      const request = JSON.stringify(MockElasticSearchClient.search.mock.calls[0][0])
      expect(request).toContain('ds_is_public')
      expect(request).toContain('ds_submitter_id')
      expect(jobQueries(querySpy)).toHaveLength(0)
    })
  })
})
