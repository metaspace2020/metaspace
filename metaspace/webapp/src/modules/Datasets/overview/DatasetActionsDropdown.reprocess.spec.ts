import { defineComponent, ref, VNode } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { DefaultApolloClient, useQuery } from '@vue/apollo-composable'
import router from '../../../router'
import store from '../../../store'
import config from '../../../lib/config'
import { DatasetActionsDropdown } from './DatasetActionsDropdown'
import { checkIfHasBrowserFiles, reprocessDatasetQuery } from '../../../api/dataset'
import { ElMessageBox, ElNotification } from '../../../lib/element-plus'
import { initMockGraphqlClient } from '../../../tests/utils/mockGraphqlClient'

// useQuery is stubbed (canned results for the dropdown's own queries); the client the component injects is the
// real mock client, so the documents it sends are checked against the schema.
vi.mock('@vue/apollo-composable', async () => ({
  ...((await vi.importActual('@vue/apollo-composable')) as Record<string, unknown>),
  useQuery: vi.fn(),
}))

/** The dropdown's two re-annotating commands, with and without the server's reprocess notice. */
describe('DatasetActionsDropdown reprocess', () => {
  const dataset = {
    id: '2021-03-11_08h29m21s',
    name: 'JD_Sampe',
    status: 'FINISHED',
    projects: [],
    databases: [],
    canEdit: true,
    canDelete: true,
    canDownload: true,
    editAccessMode: 'FULL',
  }
  const admin = { id: 'xxxx', name: 'John Doe', role: 'admin' }
  const reprocessRequiredText =
    'The changes to the analysis options require the dataset to be reprocessed. ' +
    'This dataset will be unavailable until reprocessing has completed. Do you wish to continue?'
  const reprocessRequiredOptions = {
    type: 'warning',
    confirmButtonText: 'Continue',
    cancelButtonText: 'Cancel',
    closeOnHashChange: false,
  }
  const expectedMutation = {
    mutation: reprocessDatasetQuery,
    variables: { id: dataset.id, useLithops: config.features.lithops, performEnrichment: false },
  }

  let confirmSpy: any

  beforeAll(() => {
    vi.spyOn(ElNotification, 'success').mockImplementation(() => ({ close: vi.fn() }) as any)
    ;(useQuery as any).mockImplementation((query: unknown) => ({
      result: ref(query === checkIfHasBrowserFiles ? { hasImzmlFiles: false } : {}),
      loading: ref(false),
      refetch: vi.fn(),
      onResult: vi.fn(),
    }))
  })
  afterEach(() => {
    confirmSpy?.mockRestore()
  })

  const pick = async (command: string, reprocessNotice: { docsUrl: string | null } | null) => {
    const client = initMockGraphqlClient({ Query: () => ({ dataset: () => ({ reprocessNotice }) }) })
    const mutate = vi.spyOn(client, 'mutate').mockResolvedValue({ data: { reprocessDataset: '{}' } } as any)
    const wrapper = mount(DatasetActionsDropdown, {
      global: { plugins: [store, router], provide: { [DefaultApolloClient]: client } },
      props: { dataset, currentUser: admin } as any,
    })
    await flushPromises()
    wrapper.findComponent({ name: 'ElDropdown' }).vm.$emit('command', command)
    await flushPromises()
    return { wrapper, mutate }
  }

  describe('unaffected dataset (reprocessNotice null)', () => {
    it('"Reprocess data" sends the reprocess mutation without any dialog', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm')
      const { mutate } = await pick('reprocess', null)
      expect(confirmSpy).not.toHaveBeenCalled()
      expect(mutate).toHaveBeenCalledTimes(1)
      expect(mutate).toHaveBeenCalledWith(expectedMutation)
    })

    it('imzML browser without files asks "Reprocessing required"; Continue sends the reprocess mutation', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
      const { mutate } = await pick('browser', null)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      expect(confirmSpy).toHaveBeenCalledWith(reprocessRequiredText, 'Reprocessing required', reprocessRequiredOptions)
      expect(mutate).toHaveBeenCalledTimes(1)
      expect(mutate).toHaveBeenCalledWith(expectedMutation)
    })

    it('imzML browser without files: Cancel on "Reprocessing required" sends nothing', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue('cancel')
      const { mutate } = await pick('browser', null)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      expect(mutate).not.toHaveBeenCalled()
    })
  })

  describe('affected dataset (reprocessNotice set)', () => {
    const notice = { docsUrl: 'https://docs.example.org/engine-update' }
    const paragraphs = (message: VNode) =>
      mount(defineComponent({ render: () => message }))
        .findAll('p')
        .map((p) => p.text())

    it('"Reprocess data" shows "Results may change"; Cancel sends no mutation', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue('cancel')
      const { mutate } = await pick('reprocess', notice)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      const [message, title, options] = confirmSpy.mock.calls[0]
      expect(title).toBe('Results may change')
      expect(options).toEqual(expect.objectContaining({ confirmButtonText: 'Reprocess', cancelButtonText: 'Cancel' }))
      expect(paragraphs(message)).toHaveLength(1)
      expect(paragraphs(message)[0]).toContain('last annotated before a major update of the METASPACE engine')
      expect(mutate).not.toHaveBeenCalled()
    })

    it('"Reprocess data": Reprocess sends exactly the mutation sent for an unaffected dataset', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
      const { mutate } = await pick('reprocess', notice)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      expect(confirmSpy.mock.invocationCallOrder[0]).toBeLessThan(mutate.mock.invocationCallOrder[0])
      expect(mutate).toHaveBeenCalledTimes(1)
      expect(mutate).toHaveBeenCalledWith(expectedMutation)
    })

    it('imzML browser without files shows one dialog carrying both messages; Cancel sends nothing', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue('cancel')
      const { mutate } = await pick('browser', notice)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      const [message, title] = confirmSpy.mock.calls[0]
      expect(title).toBe('Results may change')
      const texts = paragraphs(message)
      expect(texts).toHaveLength(2)
      expect(texts[0]).toBe(reprocessRequiredText)
      expect(texts[1]).toContain('last annotated before a major update of the METASPACE engine')
      expect(mutate).not.toHaveBeenCalled()
    })

    it('imzML browser without files: Reprocess sends exactly the mutation sent for an unaffected dataset', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
      const { mutate } = await pick('browser', notice)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      expect(mutate).toHaveBeenCalledTimes(1)
      expect(mutate).toHaveBeenCalledWith(expectedMutation)
    })
  })
})
