// All copy for the "Software vs Knowledgebase" page (/split) lives here so the
// text can be edited without touching the layout in SoftwareKnowledgebasePage.

/** The single source for the switch-over date shown on the page. */
export const SPLIT_DATE = '18 February 2027'

/** Contact-form category preselected when the form is opened from this page. */
export const SPLIT_CONTACT_CATEGORY = 'split'

export const SPLIT_ROUTES = {
  plans: '/plans',
  contact: `/contact?category=${SPLIT_CONTACT_CATEGORY}`,
  upload: '/upload',
  funding: '/about#funding',
  previous: '/split/pro-academic',
  faq: '#faq',
} as const

export const SPLIT_SEO = {
  title: 'METASPACE Knowledgebase and Software',
  description: `From ${SPLIT_DATE}, METASPACE becomes a free Knowledgebase and subscription Software.`,
}

export const SPLIT_HERO = {
  eyebrow: `From ${SPLIT_DATE}`,
  title: 'METASPACE Knowledgebase and Software',
  text:
    'From its inception, METASPACE has provided two services for spatial metabolomics: the largest knowledgebase ' +
    'of public datasets, and cloud software for data analysis and interpretation. To strengthen both, they become ' +
    'two clearly separate services.',
  primaryCta: 'View plans',
  secondaryCta: 'Read the FAQ',
}

export interface SplitCard {
  /** Accessible name of the card heading, which is rendered as the logo. */
  title: string
  /** Second line of the logo lockup, under the METASPACE wordmark. */
  product: string
  badge: string
  bullets: string[]
  cta: string
  to: string
  accent: 'blue' | 'pro'
}

export const SPLIT_CARDS: SplitCard[] = [
  {
    title: 'METASPACE Knowledgebase',
    product: 'Knowledgebase',
    badge: 'Free and open',
    bullets: [
      'All public datasets are open under the CC BY licence',
      'Access to all public dataset annotations and metadata',
      'Share data and annotations for publications',
      'New public datasets published in scheduled releases',
    ],
    cta: 'Submit a public dataset',
    to: SPLIT_ROUTES.upload,
    accent: 'blue',
  },
  {
    title: 'METASPACE Software',
    product: 'Software',
    badge: 'By subscription',
    bullets: [
      'End-to-end cloud software for spatial metabolomics',
      'Private data and protected sharing',
      'Downstream analysis',
      'Newly released METASPACE-ML models',
    ],
    cta: 'View plans',
    to: SPLIT_ROUTES.plans,
    accent: 'pro',
  },
]

export const SPLIT_AUDIENCE = {
  title: 'What this means for you',
  items: [
    {
      title: 'You are a METASPACE Pro user',
      text: 'Nothing changes and no action is needed. METASPACE Pro becomes METASPACE Software.',
    },
    {
      title: 'You submit public data',
      text: 'Keep doing so for free in the Knowledgebase. Your data becomes public through the scheduled releases.',
    },
    {
      title: 'You use analysis features with a free account',
      text: `From ${SPLIT_DATE} these are part of METASPACE Software. See the table below.`,
    },
  ],
}

export interface SplitTableRow {
  area: string
  knowledgebase: string[]
  software: string[]
}

export const SPLIT_TABLE = {
  title: 'What is in each',
  // "{link}" is rendered as the funding link.
  intro:
    'The METASPACE Knowledgebase is funded by grants. When a grant pays for a feature as open source, that ' +
    'feature is free in the Knowledgebase. {link}.',
  introLink: { text: 'See our grants', to: SPLIT_ROUTES.funding },
  columns: {
    area: 'Feature',
    // The product columns show the logo lockups; these are their accessible names.
    knowledgebase: 'METASPACE Knowledgebase',
    software: 'METASPACE Software',
  },
  rows: [
    {
      area: 'Account and organisation',
      knowledgebase: ['Accounts and API key', 'Groups and members', 'Projects'],
      software: ['Everything in the Knowledgebase'],
    },
    {
      area: 'Upload and annotation',
      knowledgebase: [
        'Public dataset upload and annotation through scheduled releases',
        'Metadata and ontology filters',
        'Public metabolite databases',
        'Adducts, neutral losses, chemical modifications',
        'Current METASPACE-ML models and new models funded by grants',
      ],
      software: ['Private datasets', 'Isotope-labelled compounds', 'Newly released METASPACE-ML models'],
    },
    {
      area: 'Annotation results',
      knowledgebase: ['Annotation table and filters', 'Isomer and isobar ambiguity', 'Annotation CSV export'],
      software: ['Off-sample filtering'],
    },
    {
      area: 'Visualisation',
      knowledgebase: ['Optical image overlay'],
      software: ['Everything in the Knowledgebase'],
    },
    {
      area: 'Spatial analysis',
      knowledgebase: [],
      software: ['ROI selection', 'ROI intensity CSV export', 'ROI GeoJSON export and import'],
    },
    {
      area: 'Cross-dataset comparison',
      knowledgebase: [],
      software: ['Multi-dataset comparison'],
    },
    {
      area: 'imzML Browser',
      knowledgebase: ['Pixel spectra and any-m/z ion images', 'Reference peak normalisation'],
      software: ['Kendrick plot', 'Mean spectrum'],
    },
    {
      area: 'Sharing and publishing',
      knowledgebase: ['Share links', 'Private reviewer link', 'Public project release'],
      software: ['Protected sharing of private datasets'],
    },
    {
      area: 'Tools and integrations',
      knowledgebase: ['Python client and API', 'METASPACE Converter', 'Detectability App'],
      software: ['Everything in the Knowledgebase'],
    },
    {
      area: 'Downstream analysis',
      knowledgebase: [],
      software: ['Spatial segmentation', 'Differential analysis', 'Enrichment analysis'],
    },
  ] as SplitTableRow[],
}

export const SPLIT_INFO_BOXES = [
  {
    title: 'Scheduled releases',
    text: 'New public datasets join the Knowledgebase in scheduled releases. Releases are planned to be weekly.',
  },
  {
    title: 'Your existing datasets',
    text: 'Nothing changes for datasets already on METASPACE. Public datasets stay public in the Knowledgebase.',
  },
]

export interface SplitFaqLink {
  text: string
  to: string
}

export interface SplitFaqItem {
  /** Unique key, also the ElCollapse item name. */
  id: string
  question: string
  /** Answer text; `link` is rendered in place of the "{link}" marker. */
  answer: string
  link?: SplitFaqLink
}

export interface SplitFaqSection {
  title: string
  items: SplitFaqItem[]
}

export const SPLIT_FAQ = {
  title: 'Frequently asked questions',
  anchor: 'faq',
  sections: [
    {
      title: 'General',
      items: [
        {
          id: 'why',
          question: 'Why is METASPACE making this change?',
          answer:
            'To keep a clear separation between free hosting of public data, which is committed to open science ' +
            'and supported by grants, and software that needs user support and continuous development of new ' +
            'features.',
        },
        {
          id: 'existing',
          question: 'Does this affect datasets and accounts I already have?',
          answer:
            'Your datasets and accounts stay as they are. The tools that move to the Software require a ' +
            'subscription, including on datasets already in the Knowledgebase. Off-sample filtering is the ' +
            `exception: it only affects datasets submitted after ${SPLIT_DATE}.`,
        },
        {
          id: 'open-source',
          question: 'Is the engine still open source?',
          answer: 'Yes. The annotation engine and code stay open source, and nothing about that changes.',
        },
        {
          id: 'afford',
          question: "I can't afford a subscription. What can I do?",
          answer:
            'You can still submit, annotate and share public data for free. If the subscription is out of reach ' +
            'for your lab, {link} and tell us your situation.',
          link: { text: 'send us a message', to: SPLIT_ROUTES.contact },
        },
      ],
    },
    {
      title: 'Knowledgebase',
      items: [
        {
          id: 'always-free',
          question: 'Will public submission always be free?',
          answer: 'Public submission and annotation are free, supported by current grant funding.',
        },
        {
          id: 'before-release',
          question: 'Can I see my own annotations before the scheduled release?',
          answer:
            `No. After ${SPLIT_DATE}, you see your dataset and annotations when the scheduled release that ` +
            'includes them is published.',
        },
        {
          id: 'release-frequency',
          question: 'How often are releases published?',
          answer: 'Releases are planned to be weekly.',
        },
        {
          id: 'ml-models',
          question: 'Do the METASPACE-ML models change?',
          answer:
            'Models already published stay free for public submissions. Models released after ' +
            `${SPLIT_DATE} are part of the Software.`,
        },
        {
          id: 'python-client',
          question: 'Can I still use the Python client and API?',
          answer: 'Yes. They remain part of the Knowledgebase.',
        },
      ],
    },
    {
      title: 'Software',
      items: [
        {
          id: 'moving-features',
          question: 'Which features move to the Software?',
          answer:
            'ROI selection, ROI intensity CSV export, ROI GeoJSON import and export, multi-dataset comparison, ' +
            'the Kendrick plot and mean spectrum in the imzML browser, and off-sample filtering.',
        },
        {
          id: 'pro-users',
          question: 'Does anything change for Pro users?',
          answer: "No. METASPACE Pro becomes METASPACE Software. You don't need to do anything.",
        },
        {
          id: 'cost',
          question: 'What does a subscription cost?',
          answer: 'Plans are tailored to usage. See the {link} for current plans and prices.',
          link: { text: 'plans page', to: SPLIT_ROUTES.plans },
        },
      ],
    },
  ] as SplitFaqSection[],
}

export const SPLIT_CLOSING = {
  title: 'Still have a question?',
  text:
    'Talk to us: send a message and the METASPACE team will reply by email. We are announcing this change now ' +
    "so your group can plan with this year's budget or next year's.",
  primaryCta: 'Talk to us',
  secondaryCta: 'View plans',
}

export const SPLIT_PREVIOUS_PAGE = {
  text: 'Looking for the previous Pro and Academic comparison? See the',
  linkText: 'earlier page',
  suffix: '.',
}
