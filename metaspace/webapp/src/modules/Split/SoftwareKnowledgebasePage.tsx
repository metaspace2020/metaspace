import { defineAsyncComponent, defineComponent, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { ElCollapse, ElCollapseItem, ElIcon } from '../../lib/element-plus'
import { Plus } from '@element-plus/icons-vue'
import { scrollToHashSection } from '../Plans/scrollToSection'
import {
  SPLIT_AUDIENCE,
  SPLIT_CARDS,
  SPLIT_CLOSING,
  SPLIT_FAQ,
  SPLIT_HERO,
  SPLIT_INFO_BOXES,
  SPLIT_PREVIOUS_PAGE,
  SPLIT_ROUTES,
  SPLIT_TABLE,
  SplitCard,
  SplitFaqItem,
  SplitFaqLink,
} from './splitContent'
import KnowledgebaseLogomark from '../../assets/metaspace-logomark-knowledgebase.png'
import SoftwareLogomark from '../../assets/metaspace-logomark-software.png'
// The collapsible question cards reuse the FAQ page's `.faq-collapse` styles.
import '../Faq/Faq.scss'
import './SoftwareKnowledgebasePage.scss'

// Features of one cell read as one semicolon-separated line, as in the design;
// an empty list renders a muted dash so a blank cell is never mistaken for a
// missing value.
const renderCell = (items: string[]) =>
  items.length === 0 ? (
    <span class="sk-table__empty" aria-label="Not included">
      –
    </span>
  ) : (
    items.join('; ')
  )

const MetaspaceWordmark = defineAsyncComponent(() => import('../../assets/inline/metaspace-wordmark-navy.svg'))

const LOGOMARKS: Record<SplitCard['accent'], string> = {
  blue: KnowledgebaseLogomark,
  pro: SoftwareLogomark,
}

// Plans, upload and contact open in a new tab so the reader keeps this page.
const newTab = { target: '_blank', rel: 'noopener noreferrer' }

// Copy carries an optional link at the "{link}" marker so it stays one string
// in splitContent while the link is still a real anchor.
const renderWithLink = (text: string, link?: SplitFaqLink) => {
  if (!link) {
    return text
  }
  const [before, after] = text.split('{link}')
  return (
    <>
      {before}
      <a
        href={link.to}
        {...(link.to.startsWith('#') ? {} : newTab)}
        onClick={link.to.startsWith('#') ? (e: MouseEvent) => scrollToHashSection(e, link.to) : undefined}
      >
        {link.text}
      </a>
      {after}
    </>
  )
}

// A multi-paragraph answer is an array; the link marker may appear in any paragraph.
const renderAnswer = (item: SplitFaqItem) =>
  (Array.isArray(item.answer) ? item.answer : [item.answer]).map((paragraph, i) => (
    <p key={i} class="sk-faq__answer">
      {renderWithLink(paragraph, item.link)}
    </p>
  ))

// Logomark, wordmark and product line. `size` picks the card or the table variant.
const renderLockup = (accent: SplitCard['accent'], product: string, size: 'card' | 'table', attrs = {}) => {
  const px = size === 'card' ? 54 : 30
  return (
    <span class={`sk-lockup sk-lockup--${size}`} {...attrs}>
      <img src={LOGOMARKS[accent]} alt="" class="sk-lockup__logomark -ml-1.5" width={px} height={px} />
      <span class="sk-lockup__text">
        <MetaspaceWordmark class="sk-lockup__wordmark" />
        <span class="sk-lockup__product">{product}</span>
      </span>
    </span>
  )
}

// The logo is the card's heading: announced once through the h2's aria-label,
// with the artwork and the product line hidden from assistive technology.
const renderCardLogo = (card: SplitCard) => (
  <h2 class="sk-card__logo" aria-label={card.title}>
    {renderLockup(card.accent, card.product, 'card', { 'aria-hidden': 'true' })}
  </h2>
)

// Table column header: the same lockup, smaller, announced through role="img".
const renderColumnLogo = (accent: SplitCard['accent'], product: string, label: string) =>
  renderLockup(accent, product, 'table', { role: 'img', 'aria-label': label })

export default defineComponent({
  name: 'SoftwareKnowledgebasePage',
  setup() {
    const openFaqItems = ref<string[]>([])

    return () => (
      <div class="sk-page">
        <header class="sk-hero">
          <div class="sk-shell">
            <p class="sk-eyebrow">{SPLIT_HERO.eyebrow}</p>
            <h1 class="sk-h1">{SPLIT_HERO.title}</h1>
            <p class="sk-lede">{SPLIT_HERO.text}</p>
            <div class="sk-ctas">
              <a href={SPLIT_ROUTES.plans} class="sk-btn sk-btn--primary" data-cta="hero-view-plans" {...newTab}>
                {SPLIT_HERO.primaryCta}
              </a>
              <a
                href={SPLIT_ROUTES.faq}
                class="sk-btn sk-btn--secondary"
                data-cta="hero-read-faq"
                onClick={(e: MouseEvent) => scrollToHashSection(e, SPLIT_ROUTES.faq)}
              >
                {SPLIT_HERO.secondaryCta}
              </a>
            </div>
          </div>
        </header>

        <section class="sk-section" aria-label="The two services">
          <div class="sk-shell">
            <div class="sk-cards">
              {SPLIT_CARDS.map((card) => (
                <article key={card.title} class={`sk-card sk-card--${card.accent}`}>
                  <div class="sk-card__header">
                    {renderCardLogo(card)}
                    <span class="sk-badge">{card.badge}</span>
                  </div>
                  <ul class="sk-card__bullets">
                    {card.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                  <a
                    href={card.to}
                    class={`sk-btn ${card.accent === 'pro' ? 'sk-btn--primary' : 'sk-btn--secondary'}`}
                    data-cta={`card-${card.accent}`}
                    {...newTab}
                  >
                    {card.cta}
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section class="sk-section sk-section--tint" aria-labelledby="sk-audience-title">
          <div class="sk-shell">
            <h2 id="sk-audience-title" class="sk-h2">
              {SPLIT_AUDIENCE.title}
            </h2>
            <div class="sk-columns">
              {SPLIT_AUDIENCE.items.map((item) => (
                <div key={item.title} class="sk-column">
                  <h3 class="sk-h3">{item.title}</h3>
                  <p class="sk-text">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" class="sk-section" aria-labelledby="sk-table-title">
          <div class="sk-shell">
            <h2 id="sk-table-title" class="sk-h2">
              {SPLIT_TABLE.title}
            </h2>
            <p class="sk-table-intro" data-test="table-intro">
              {renderWithLink(SPLIT_TABLE.intro, SPLIT_TABLE.introLink)}
            </p>
            <div class="sk-table-wrap">
              <table class="sk-table">
                <thead>
                  <tr>
                    <th scope="col" class="sk-table__feature">
                      {SPLIT_TABLE.columns.area}
                    </th>
                    <th scope="col">{renderColumnLogo('blue', 'Knowledgebase', SPLIT_TABLE.columns.knowledgebase)}</th>
                    <th scope="col" class="sk-table__software">
                      {renderColumnLogo('pro', 'Software', SPLIT_TABLE.columns.software)}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {SPLIT_TABLE.rows.map((row) => (
                    <tr key={row.area}>
                      <th scope="row">{row.area}</th>
                      <td>{renderCell(row.knowledgebase)}</td>
                      <td class="sk-table__software">{renderCell(row.software)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section class="sk-section sk-section--tight" aria-label="Release schedule and existing datasets">
          <div class="sk-shell">
            <div class="sk-info-boxes">
              {SPLIT_INFO_BOXES.map((box) => (
                <div key={box.title} class="sk-info-box">
                  <h3 class="sk-h3">{box.title}</h3>
                  <p class="sk-text">{box.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id={SPLIT_FAQ.anchor} class="sk-section sk-faq" aria-labelledby="sk-faq-title">
          <div class="sk-shell">
            <h2 id="sk-faq-title" class="sk-h2">
              {SPLIT_FAQ.title}
            </h2>
            <ElCollapse
              modelValue={openFaqItems.value}
              onUpdate:modelValue={(value: string[]) => (openFaqItems.value = value)}
              class="faq-collapse"
              {...({} as any)}
            >
              {SPLIT_FAQ.sections.map((section) => (
                <div key={section.title} class="sk-faq__section">
                  <h3 class="sk-h3 sk-faq__section-title">{section.title}</h3>
                  {section.items.map((item) => (
                    <ElCollapseItem key={item.id} name={item.id} class="faq-collapse-item" {...({} as any)}>
                      {{
                        title: () => (
                          <div class="flex items-center justify-between w-full py-4 px-6">
                            <span class="text-lg font-medium text-gray-900 text-left">{item.question}</span>
                            <ElIcon
                              class={`flex-shrink-0 ml-4 transition-transform duration-200 ${
                                openFaqItems.value.includes(item.id) ? 'rotate-45' : ''
                              }`}
                              size={24}
                              {...({} as any)}
                            >
                              <Plus />
                            </ElIcon>
                          </div>
                        ),
                        default: () => <div class="px-6 pb-6 pt-2">{renderAnswer(item)}</div>,
                      }}
                    </ElCollapseItem>
                  ))}
                </div>
              ))}
            </ElCollapse>
          </div>
        </section>

        <section class="sk-section sk-section--ink" aria-labelledby="sk-closing-title">
          <div class="sk-shell sk-closing">
            <div>
              <h2 id="sk-closing-title" class="sk-h2">
                {SPLIT_CLOSING.title}
              </h2>
              <p class="sk-lede">{SPLIT_CLOSING.text}</p>
            </div>
            <div class="sk-ctas">
              <a href={SPLIT_ROUTES.contact} class="sk-btn sk-btn--primary" data-cta="closing-contact" {...newTab}>
                {SPLIT_CLOSING.primaryCta}
              </a>
              <a href={SPLIT_ROUTES.plans} class="sk-btn sk-btn--secondary" data-cta="closing-view-plans" {...newTab}>
                {SPLIT_CLOSING.secondaryCta}
              </a>
            </div>
          </div>
        </section>

        <div class="sk-shell">
          <p class="sk-previous" data-test="previous-page-link">
            {SPLIT_PREVIOUS_PAGE.text}{' '}
            <RouterLink to={SPLIT_ROUTES.previous}>{SPLIT_PREVIOUS_PAGE.linkText}</RouterLink>
            {SPLIT_PREVIOUS_PAGE.suffix}
          </p>
        </div>
      </div>
    )
  },
})
