import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import router from '../../router'
import SplitPage from './Split'

const RouterLinkStub = { props: ['to'], template: '<a :href="to"><slot /></a>' }

describe('SplitPage (earlier Pro x Academic explainer)', () => {
  it('marks itself obsolete, with the end date and a link to the current announcement', () => {
    const wrapper = mount(SplitPage, { global: { plugins: [router], stubs: { RouterLink: RouterLinkStub } } })
    expect(wrapper.find('.header p').text()).toBe('Obsolete by the change to METASPACE Knowledgebase and Software.')
    const note = wrapper.find('[data-test="obsolete-note"]')
    expect(note.text()).toContain('This page applies only until 16 February 2027.')
    const link = note.find('a')
    expect(link.text()).toBe('announcement of METASPACE Knowledgebase and Software')
    expect(link.attributes('href')).toBe('/split')
  })
})
