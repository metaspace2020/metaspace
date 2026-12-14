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
  features: '#features',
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
  /** Answer text, or one string per paragraph; `link` is rendered in place of the "{link}" marker. */
  answer: string | string[]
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
          answer: [
            'To give each part of METASPACE a clear purpose and a secure future.',
            "The Knowledgebase is the community's open resource for spatial metabolomics: public datasets from " +
              'labs around the world, molecularly annotated, free to explore, cite and reuse under CC BY. It is ' +
              'where you share the data behind a publication and where anyone can learn from data others have ' +
              'shared. It is funded by grants and stays free.',
            'The Software is the end-to-end solution built on top of it. It takes you from raw data to results in ' +
              'one place, with private projects and the analysis tools. An end-to-end product needs continuous ' +
              'development and user support, and subscriptions pay for that work.',
            'Separating the two makes it clear what is free and why, and lets us keep improving both.',
          ],
        },
        {
          id: 'features',
          question: 'Which features will be available in the Knowledgebase and in the Software?',
          answer:
            'The Knowledgebase provides everything needed for free and FAIR submission of datasets for publication ' +
            'or sharing with the community, and for everyone to access, visualise and search them. The Software ' +
            'provides data submission, privacy, collaborative sharing and end-to-end analysis and interpretation, ' +
            'including ROI selection, ROI intensity CSV export, ROI GeoJSON import and export, multi-dataset ' +
            'comparison, the Kendrick plot and mean spectrum in the imzML browser, and off-sample filtering. ' +
            'For the full list of features, see {link}.',
          link: { text: 'what is in each', to: SPLIT_ROUTES.features },
        },
        {
          id: 'existing',
          question:
            'What happens with the datasets, accounts or subscription I already have on METASPACE Academic or ' +
            'METASPACE Pro?',
          answer:
            'Datasets in METASPACE Academic become datasets of the Knowledgebase and continue to be provided ' +
            'publicly under the CC BY 4.0 licence for free. Datasets in METASPACE Pro become datasets in METASPACE ' +
            'Software, available to you provided you have a subscription. Your METASPACE Academic account becomes ' +
            'an account in the Knowledgebase. Your account and subscription to METASPACE Pro convert to a ' +
            'subscription to METASPACE Software.',
        },
        {
          id: 'open-source',
          question: 'Is the engine for FDR-controlled annotation still open source?',
          answer:
            'Yes. The original annotation engine using MSM as published in {link} and the underlying source code ' +
            'remain open and available for free in the Knowledgebase.',
          link: { text: 'Palmer et al., Nature Methods 2017', to: 'https://doi.org/10.1038/nmeth.4072' },
        },
        {
          id: 'afford',
          question: "I can't afford a subscription. What can I do?",
          answer:
            'You can still submit, annotate and share data publicly under the CC BY 4.0 licence for free. If the ' +
            'subscription is out of reach for your lab, {link} and share more about your situation.',
          link: { text: 'send us a message', to: SPLIT_ROUTES.contact },
        },
      ],
    },
    {
      title: 'Knowledgebase',
      items: [
        {
          id: 'always-free',
          question: 'Does submission of datasets for publication or public sharing remain free?',
          answer:
            'Yes. Submission and annotation of datasets submitted for public use remain free, supported by ' +
            'current grant funding.',
        },
        {
          id: 'before-release',
          question: "I have submitted a dataset to the Knowledgebase but don't see it published. Why?",
          answer:
            'Datasets submitted to the Knowledgebase become available to you and everyone else publicly after the ' +
            'batch annotation and the scheduled public release. Releases are planned to be weekly.',
        },
        {
          id: 'release-frequency',
          question: 'How often are releases published?',
          answer: 'Releases are planned to be weekly.',
        },
        {
          id: 'ml-models',
          question: 'Can I use METASPACE-ML in the Software and the Knowledgebase?',
          answer:
            'The METASPACE-ML models published in {link} are available in the Knowledgebase, as are new models ' +
            'developed as open source and funded by grants. Other new METASPACE-ML models released after ' +
            `${SPLIT_DATE} are available only in the Software.`,
          link: {
            text: 'Wadie et al., Nature Communications 2024',
            to: 'https://doi.org/10.1038/s41467-024-52213-9',
          },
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
          id: 'pro-users',
          question: 'Does anything change for Pro users?',
          answer:
            'No. Your subscription to Pro converts into a subscription to the Software. All features, accounts, ' +
            'datasets and functionality available to you in Pro will be available in the Software.',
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
