import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, nextTick } from 'vue'
import { DefaultApolloClient } from '@vue/apollo-composable'
import DatasetItemActions from './DatasetItemActions'
import router from '../../../router'
import store from '../../../store'
import config from '../../../lib/config'
import { reprocessDatasetQuery } from '../../../api/dataset'
import { ElMessageBox, ElNotification } from '../../../lib/element-plus'
import { initMockGraphqlClient } from '../../../tests/utils/mockGraphqlClient'

/** The "Reprocess dataset" link in the dataset list, with and without the server's reprocess notice. */
describe('DatasetItemActions reprocess', () => {
  const dataset = {
    id: 'mockdataset',
    name: 'Mock dataset',
    status: 'FINISHED',
    projects: [],
    submitter: { id: 'submitter' },
    canEdit: false,
    canDelete: false,
    canDownload: true,
    editAccessMode: null,
  }
  const expectedMutation = {
    mutation: reprocessDatasetQuery,
    variables: { id: 'mockdataset', useLithops: config.features.lithops },
  }

  let confirmSpy: any

  beforeAll(() => {
    vi.spyOn(ElNotification, 'success').mockImplementation(() => ({ close: vi.fn() }) as any)
  })
  afterEach(() => {
    confirmSpy?.mockRestore()
  })

  const clickReprocess = async (reprocessNotice: { docsUrl: string | null } | null) => {
    const client = initMockGraphqlClient({ Query: () => ({ dataset: () => ({ reprocessNotice }) }) })
    const mutate = vi.spyOn(client, 'mutate').mockResolvedValue({ data: { reprocessDataset: '{}' } } as any)
    const wrapper = mount(DatasetItemActions, {
      global: { plugins: [router, store], provide: { [DefaultApolloClient]: client } },
      // the link is shown only where the dataset overview page is off
      props: { showOverview: false, dataset, metadata: {}, currentUser: { id: 'admin', role: 'admin' } },
    })
    await flushPromises()
    await nextTick()
    await wrapper.find('.ds-reprocess a').trigger('click')
    await flushPromises()
    return { wrapper, mutate }
  }

  describe('unaffected dataset (reprocessNotice null)', () => {
    it('sends the reprocess mutation without any dialog', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm')
      const { mutate } = await clickReprocess(null)
      expect(confirmSpy).not.toHaveBeenCalled()
      expect(mutate).toHaveBeenCalledTimes(1)
      expect(mutate).toHaveBeenCalledWith(expectedMutation)
    })
  })

  describe('affected dataset (reprocessNotice set)', () => {
    const notice = { docsUrl: 'https://docs.example.org/engine-update' }

    it('shows "Results may change" before any request; Cancel sends no mutation', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue('cancel')
      const { mutate } = await clickReprocess(notice)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      const [message, title, options] = confirmSpy.mock.calls[0]
      expect(title).toBe('Results may change')
      expect(options).toEqual(expect.objectContaining({ confirmButtonText: 'Reprocess', cancelButtonText: 'Cancel' }))
      const rendered = mount(defineComponent({ render: () => message }))
      expect(rendered.text()).toContain('last annotated before a major update of the METASPACE engine')
      expect(rendered.find('a').attributes('href')).toBe(notice.docsUrl)
      expect(mutate).not.toHaveBeenCalled()
    })

    it('Reprocess sends exactly the mutation sent for an unaffected dataset', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
      const { mutate } = await clickReprocess(notice)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      expect(confirmSpy.mock.invocationCallOrder[0]).toBeLessThan(mutate.mock.invocationCallOrder[0])
      expect(mutate).toHaveBeenCalledTimes(1)
      expect(mutate).toHaveBeenCalledWith(expectedMutation)
    })
  })
})
