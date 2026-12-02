import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { DefaultApolloClient } from '@vue/apollo-composable'
import MetadataEditPage from './MetadataEditPage.vue'
import store from '../../store'
import router from '../../router'
import config from '../../lib/config'
import { updateDatasetQuery } from '../../api/metadata'
import { ElMessage, ElMessageBox } from '../../lib/element-plus'
import { initMockGraphqlClient } from '../../tests/utils/mockGraphqlClient'

// useQuery is stubbed (one canned result for every query the page reads: user, dataset status, system health);
// the injected client is the real mock client, so the documents it sends are checked against the schema.
vi.mock('@vue/apollo-composable', async () => ({
  ...((await vi.importActual('@vue/apollo-composable')) as Record<string, unknown>),
  useQuery: vi.fn(() => ({
    result: ref({
      currentUser: { id: 'u', role: 'user' },
      dataset: { status: 'FINISHED' },
      systemHealth: { canMutate: true, canProcessDatasets: true },
    }),
    loading: ref(false),
    subscribeToMore: vi.fn(),
    onResult: vi.fn(),
  })),
}))

/** The metadata editor's second save (reprocess: true) after the server answers 'reprocessing_needed'. */
describe('MetadataEditPage reprocess', () => {
  const reprocessRequiredText =
    'The changes to the analysis options require the dataset to be reprocessed. ' +
    'This dataset will be unavailable until reprocessing has completed. Do you wish to continue?'
  const reprocessRequiredOptions = {
    type: 'warning',
    confirmButtonText: 'Continue',
    cancelButtonText: 'Cancel',
    closeOnHashChange: false,
  }
  const reprocessingNeeded = {
    graphQLErrors: [{ message: JSON.stringify({ type: 'reprocessing_needed', message: 'Reprocessing needed.' }) }],
  }
  // a changed analysis option, the kind of edit the server answers with 'reprocessing_needed'
  const formValue = {
    datasetId: 'ds1',
    mode: 'v2',
    metadataV2Json: '{"document":{}}',
    initialMetadataV2Json: '{"document":{}}',
    missingRequired: [],
    metaspaceOptions: { name: 'n', ppm: 5 },
    initialMetaspaceOptions: { name: 'n', ppm: 3 },
  }
  const firstVariables = {
    id: 'ds1',
    input: { ppm: 5 },
    useLithops: config.features.lithops,
    performEnrichment: undefined,
  }

  let confirmSpy: any
  let backSpy: any

  beforeAll(() => store.replaceState({ ...store.state, route: { params: { dataset_id: 'ds1' } } } as any))
  beforeEach(() => {
    backSpy = vi.spyOn(router, 'back').mockImplementation(() => undefined)
    vi.spyOn(ElMessage as any, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => {
    confirmSpy?.mockRestore()
    backSpy.mockRestore()
  })

  const submit = async (
    reprocessNotice: { docsUrl: string | null } | null,
    dataset: () => unknown = () => ({ reprocessNotice })
  ) => {
    const client = initMockGraphqlClient({ Query: () => ({ dataset }) })
    const mutate = vi
      .spyOn(client, 'mutate')
      .mockRejectedValueOnce(reprocessingNeeded)
      .mockResolvedValue({ data: { updateDataset: '{}' } } as any)
    const editorStub = {
      template: '<div />',
      methods: { getFormValueForSubmit: () => JSON.parse(JSON.stringify(formValue)) },
      data: () => ({ datasetName: 'ds', loadFailed: false, v2Complete: true, v2: { requestFocus: vi.fn() } }),
    }
    const page = mount(MetadataEditPage, {
      global: {
        plugins: [store, router],
        provide: { [DefaultApolloClient as any]: client },
        stubs: { MetadataEditor: editorStub, 'el-button': { template: '<button><slot /></button>' } },
      },
    })
    await (page.vm as any).handleSubmit()
    await flushPromises()
    return { page, mutate }
  }

  describe('unaffected dataset (reprocessNotice null)', () => {
    it('asks "Reprocessing required"; Continue repeats the save with reprocess: true', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
      const { mutate } = await submit(null)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      expect(confirmSpy).toHaveBeenCalledWith(reprocessRequiredText, 'Reprocessing required', reprocessRequiredOptions)
      expect(mutate).toHaveBeenCalledTimes(2)
      expect(mutate.mock.calls[0][0]).toEqual({ mutation: updateDatasetQuery, variables: firstVariables })
      expect(mutate.mock.calls[1][0]).toEqual({
        mutation: updateDatasetQuery,
        variables: { ...firstVariables, reprocess: true },
      })
      expect(backSpy).toHaveBeenCalledTimes(1)
    })

    it('Cancel on "Reprocessing required" sends nothing more and stays on the page', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue('cancel')
      const { page, mutate } = await submit(null)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      expect(mutate).toHaveBeenCalledTimes(1)
      expect(backSpy).not.toHaveBeenCalled()
      expect((page.vm as any).state.isSubmitting).toBe(false)
    })
  })

  describe('affected dataset (reprocessNotice set)', () => {
    const notice = { docsUrl: 'https://docs.example.org/engine-update' }

    it('shows one "Results may change" dialog carrying both messages before the second save', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
      const { mutate } = await submit(notice)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      const [message, title, options] = confirmSpy.mock.calls[0]
      expect(title).toBe('Results may change')
      expect(options).toEqual(expect.objectContaining({ confirmButtonText: 'Reprocess', cancelButtonText: 'Cancel' }))
      const texts = mount(defineComponent({ render: () => message }))
        .findAll('p')
        .map((p) => p.text())
      expect(texts).toHaveLength(2)
      expect(texts[0]).toBe(reprocessRequiredText)
      expect(texts[1]).toContain('last annotated before a major update of the METASPACE engine')
      // shown after the first save was refused and before the second one
      expect(mutate.mock.invocationCallOrder[0]).toBeLessThan(confirmSpy.mock.invocationCallOrder[0])
      expect(confirmSpy.mock.invocationCallOrder[0]).toBeLessThan(mutate.mock.invocationCallOrder[1])
    })

    it('Reprocess repeats the save with reprocess: true exactly as for an unaffected dataset', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
      const { mutate } = await submit(notice)
      expect(mutate).toHaveBeenCalledTimes(2)
      expect(mutate.mock.calls[0][0]).toEqual({ mutation: updateDatasetQuery, variables: firstVariables })
      expect(mutate.mock.calls[1][0]).toEqual({
        mutation: updateDatasetQuery,
        variables: { ...firstVariables, reprocess: true },
      })
      expect(backSpy).toHaveBeenCalledTimes(1)
    })

    it('Cancel sends nothing more and leaves the page as an unaffected Cancel does', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue('cancel')
      const { page, mutate } = await submit(notice)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      expect(mutate).toHaveBeenCalledTimes(1)
      expect(backSpy).not.toHaveBeenCalled()
      expect((page.vm as any).state.isSubmitting).toBe(false)
    })
  })

  describe('the notice query fails', () => {
    it('shows no dialog, sends no second save and releases the submitting state', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
      const { page, mutate } = await submit(null, () => {
        throw new Error('reprocessNotice resolver failed')
      })
      expect(confirmSpy).not.toHaveBeenCalled()
      expect(mutate).toHaveBeenCalledTimes(1)
      expect(backSpy).not.toHaveBeenCalled()
      expect((page.vm as any).state.isSubmitting).toBe(false)
    })
  })
})
