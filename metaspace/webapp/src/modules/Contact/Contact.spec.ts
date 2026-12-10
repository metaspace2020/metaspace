import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

const query = ref<Record<string, string>>({})

vi.mock('vue-router', async () => {
  const actual: any = await vi.importActual('vue-router')
  return { ...actual, useRoute: () => ({ query: query.value }) }
})

vi.mock('@vue/apollo-composable', () => ({
  DefaultApolloClient: Symbol('apollo'),
  useQuery: vi.fn(() => ({ onResult: vi.fn(), result: ref(null), loading: ref(false) })),
}))

import ContactPage from './Contact'

// The global test setup mocks ElSelect/ElOption as plain divs, so their props
// fall through as attributes (`modelvalue`, `label`) that the DOM can be read for.
const mountContact = () => mount(ContactPage)
const selectedCategory = (wrapper: ReturnType<typeof mountContact>) =>
  wrapper.find('.mock-el-select').attributes('modelvalue')

describe('ContactPage category', () => {
  it('offers the Software and Knowledgebase change category', () => {
    query.value = {}
    const wrapper = mountContact()
    const labels = wrapper.findAll('.mock-el-option').map((o) => o.attributes('label'))
    expect(labels).toContain('Software and Knowledgebase change')
    expect(selectedCategory(wrapper)).toBe('')
  })

  it('preselects the category named in the query string', () => {
    query.value = { category: 'split' }
    const wrapper = mountContact()
    expect(selectedCategory(wrapper)).toBe('split')
  })

  it('ignores an unknown category in the query string', () => {
    query.value = { category: 'nope' }
    const wrapper = mountContact()
    expect(selectedCategory(wrapper)).toBe('')
  })
})
