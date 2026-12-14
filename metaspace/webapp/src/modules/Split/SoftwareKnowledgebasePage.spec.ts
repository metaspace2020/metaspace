import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import router, { routes } from '../../router'
import { getSeoMetaForRoute } from '../../lib/useSeo'
import SoftwareKnowledgebasePage from './SoftwareKnowledgebasePage'
import { SPLIT_CARDS, SPLIT_DATE, SPLIT_FAQ, SPLIT_HERO, SPLIT_SEO, SPLIT_TABLE } from './splitContent'

// The global test setup stubs RouterLink as a bare div; render the target so
// the link assertions below can read it.
const RouterLinkStub = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const mountPage = () =>
  mount(SoftwareKnowledgebasePage, {
    global: { plugins: [router], stubs: { RouterLink: RouterLinkStub } },
    attachTo: document.body,
  })

const faqItemCount = SPLIT_FAQ.sections.reduce((n, section) => n + section.items.length, 0)

describe('SoftwareKnowledgebasePage', () => {
  it('has exactly one h1 with the page title', () => {
    const wrapper = mountPage()
    const h1s = wrapper.findAll('h1')
    expect(h1s).toHaveLength(1)
    expect(h1s[0].text()).toBe(SPLIT_HERO.title)
    wrapper.unmount()
  })

  it('shows the switch-over date from the single constant', () => {
    const wrapper = mountPage()
    expect(SPLIT_DATE).toBe('18 February 2027')
    expect(wrapper.text()).toContain(`From ${SPLIT_DATE}`)
    wrapper.unmount()
  })

  it('renders the comparison table from the config with scoped header cells', () => {
    const wrapper = mountPage()
    const table = wrapper.find('table.sk-table')
    expect(table.exists()).toBe(true)
    const colHeaders = table.findAll('thead th[scope="col"]')
    expect(colHeaders).toHaveLength(3)
    expect(colHeaders[0].text()).toBe('Feature')
    // The product columns are logo lockups with an accessible name and no other text.
    const lockups = colHeaders.slice(1).map((th) => th.find('[role="img"]'))
    expect(lockups.map((l) => l.attributes('aria-label'))).toEqual(['METASPACE Knowledgebase', 'METASPACE Software'])
    expect(lockups.map((l) => l.find('img').attributes('alt'))).toEqual(['', ''])
    expect(lockups.map((l) => l.find('img').attributes('width'))).toEqual(['30', '30'])
    expect(lockups.map((l) => l.find('.sk-lockup__product').text())).toEqual(['Knowledgebase', 'Software'])
    // The old footnote is gone; the funding line sits above the table instead.
    expect(wrapper.text()).not.toContain('When grants fund specific functionality')
    const intro = wrapper.find('[data-test="table-intro"]')
    expect(intro.text()).toBe(
      'The METASPACE Knowledgebase is funded by grants. When a grant pays for a feature as open source, that ' +
        'feature is free in the Knowledgebase. See our grants.'
    )
    expect(intro.find('a').attributes('href')).toBe('/about#funding')
    expect(wrapper.text()).not.toMatch(/20,000/)
    const rowHeaders = table.findAll('tbody th[scope="row"]')
    expect(rowHeaders.map((th) => th.text())).toEqual(SPLIT_TABLE.rows.map((row) => row.area))
    // Empty Knowledgebase cells carry a labelled dash, never a blank.
    const dashes = table.findAll('.sk-table__empty')
    expect(dashes).toHaveLength(3)
    expect(dashes[0].attributes('aria-label')).toBe('Not included')
    expect(table.text()).toContain('through scheduled releases')
    // The table scrolls inside its own container at phone width.
    expect(wrapper.find('.sk-table-wrap').exists()).toBe(true)
    wrapper.unmount()
  })

  it('links the calls to action to plans, the contact form, upload, the FAQ and the earlier page', () => {
    const wrapper = mountPage()
    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href'))
    expect(hrefs).toContain('/plans')
    expect(hrefs).toContain('/contact?category=split')
    expect(hrefs).toContain('/upload')
    // Plans, upload and contact open in a new tab; the FAQ anchor and the earlier page do not.
    const external = wrapper.findAll('a').filter((a) => /^\/(plans|upload|contact)/.test(a.attributes('href') || ''))
    expect(external.length).toBeGreaterThanOrEqual(6)
    for (const a of external) {
      expect(a.attributes('target')).toBe('_blank')
      expect(a.attributes('rel')).toBe('noopener noreferrer')
    }
    expect(wrapper.find('[data-cta="hero-read-faq"]').attributes('href')).toBe('#faq')
    expect(wrapper.find('section#faq').exists()).toBe(true)
    const previous = wrapper.find('[data-test="previous-page-link"]')
    expect(previous.text()).toBe('Looking for the previous Pro and Academic comparison? See the earlier page.')
    expect(previous.find('a').attributes('href')).toBe('/split/pro-academic')
    wrapper.unmount()
  })

  it('ships no placeholder or quote copy', () => {
    const wrapper = mountPage()
    const text = wrapper.text()
    expect(text).not.toMatch(/TODO|\[[A-Z ]+\]|Request a quote|weekly releases/)
    wrapper.unmount()
  })

  it('renders the FAQ as collapsible cards grouped in three sections, closed by default', async () => {
    const wrapper = mountPage()
    expect(wrapper.findAll('.sk-faq__section-title').map((h) => h.text())).toEqual([
      'General',
      'Knowledgebase',
      'Software',
    ])
    const items = wrapper.findAll('.faq-collapse-item')
    expect(items).toHaveLength(faqItemCount)
    expect(wrapper.findAll('.faq-collapse-item.is-active')).toHaveLength(0)

    const header = items[0].find('.el-collapse-item__header')
    await header.trigger('click')
    await nextTick()
    expect(items[0].classes()).toContain('is-active')
    expect(items[0].text()).toContain('To give each part of METASPACE a clear purpose')
    // A multi-paragraph answer renders one paragraph per entry.
    expect(items[0].findAll('.sk-faq__answer')).toHaveLength(4)
    expect(items[0].find('.mock-el-icon').classes()).toContain('rotate-45')

    // Keyboard: Enter on the focused header toggles it back.
    await header.trigger('keydown', { key: 'Enter', code: 'Enter', keyCode: 13 })
    await nextTick()
    expect(items[0].classes()).not.toContain('is-active')
    wrapper.unmount()
  })

  it('renders the three audience columns, two cards and two info boxes', () => {
    const wrapper = mountPage()
    expect(wrapper.findAll('.sk-column')).toHaveLength(3)
    expect(wrapper.findAll('.sk-card')).toHaveLength(2)
    expect(wrapper.findAll('.sk-info-box')).toHaveLength(2)
    wrapper.unmount()
  })

  it('uses the logo as each card heading, announced once, with a badge beside it', () => {
    const wrapper = mountPage()
    const cards = wrapper.findAll('.sk-card')
    expect(cards.map((card) => card.find('h2').attributes('aria-label'))).toEqual([
      'METASPACE Knowledgebase',
      'METASPACE Software',
    ])
    for (const card of cards) {
      const heading = card.find('h2')
      expect(heading.find('[aria-hidden="true"]').exists()).toBe(true)
      const logomark = heading.find('img')
      expect(logomark.attributes('alt')).toBe('')
      expect(logomark.attributes('width')).toBe('54')
      expect(card.findAll('.sk-btn')).toHaveLength(1)
    }
    expect(cards[0].find('.sk-lockup__product').text()).toBe('Knowledgebase')
    expect(cards[1].find('.sk-lockup__product').text()).toBe('Software')
    expect(cards.map((card) => card.find('.sk-badge').text())).toEqual(['Free and open', 'By subscription'])
    cards.forEach((card, i) => {
      expect(card.findAll('.sk-card__bullets li').map((li) => li.text())).toEqual(SPLIT_CARDS[i].bullets)
    })
    wrapper.unmount()
  })

  it('offers "Talk to us" in the closing strip, linking to the contact form', () => {
    const wrapper = mountPage()
    const talk = wrapper.find('[data-cta="closing-contact"]')
    expect(talk.text()).toBe('Talk to us')
    expect(talk.attributes('href')).toBe('/contact?category=split')
    expect(wrapper.text()).not.toContain('Send us a message')
    wrapper.unmount()
  })
})

describe('split routes', () => {
  it('serves the new page at /split and the earlier page at /split/pro-academic', () => {
    const split = routes.find((route: any) => route.path === '/split')
    const previous = routes.find((route: any) => route.path === '/split/pro-academic')
    expect(split?.name).toBe('split')
    expect(previous?.name).toBe('split-pro-academic')
    expect(split.component).not.toBe(previous.component)
    expect(router.resolve('/split').name).toBe('split')
    expect(router.resolve('/split/pro-academic').name).toBe('split-pro-academic')
  })

  it('sets the page title and meta description', () => {
    const head = getSeoMetaForRoute({ name: 'split', path: '/split' })
    expect(head.title).toBe(SPLIT_SEO.title)
    const description = head.meta.find((m: any) => m.name === 'description')?.content
    expect(description).toBe('From 18 February 2027, METASPACE becomes a free Knowledgebase and subscription Software.')
  })
})
