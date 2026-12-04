// The public dashboard mirrors the old admin console: one at-a-glance page per
// console area. This registry drives the sidebar, the section API, and the
// redirects from legacy admin URLs. It has no runtime dependencies so the
// request proxy can import it.

export const CONSOLE_SECTION_SLUGS = [
  'captions',
  'caption-requests',
  'images',
  'communities',
  'studies',
  'humor-flavors',
  'llm-prompt-chains',
  'llm-responses',
  'moderation',
] as const

export type ConsoleSectionSlug = (typeof CONSOLE_SECTION_SLUGS)[number]

export type ConsoleSectionIcon =
  | 'captions'
  | 'requests'
  | 'images'
  | 'communities'
  | 'studies'
  | 'humor'
  | 'chains'
  | 'models'
  | 'moderation'

export type ConsoleSectionInfo = {
  slug: ConsoleSectionSlug
  title: string
  navLabel: string
  subtitle: string
  group: string
  icon: ConsoleSectionIcon
  /** Old admin console paths (and their sub-paths) that now lead here. */
  legacyPaths: string[]
}

export const CONSOLE_SECTIONS: Record<ConsoleSectionSlug, ConsoleSectionInfo> =
  {
    captions: {
      slug: 'captions',
      title: 'Captions',
      navLabel: 'Captions',
      subtitle:
        'Caption output, visibility, likes, and the humor flavors behind them.',
      group: 'Captions',
      icon: 'captions',
      legacyPaths: ['/captions', '/caption', '/caption-examples', '/insights'],
    },
    'caption-requests': {
      slug: 'caption-requests',
      title: 'Caption requests',
      navLabel: 'Caption Requests',
      subtitle:
        'Who is asking for captions, for which images, and how many come back.',
      group: 'Captions',
      icon: 'requests',
      legacyPaths: [
        '/caption-requests',
        '/caption-request',
        '/caption-jobs',
        '/caption-job',
      ],
    },
    images: {
      slug: 'images',
      title: 'Images',
      navLabel: 'Images',
      subtitle:
        'Public image uploads, common-use categories, and the most captioned images.',
      group: 'Images',
      icon: 'images',
      legacyPaths: [
        '/images',
        '/image',
        '/image-categories',
        '/common-use',
        '/external-image-replacement-jobs',
        '/user-images',
      ],
    },
    communities: {
      slug: 'communities',
      title: 'Communities',
      navLabel: 'Communities',
      subtitle:
        'Communities, their context entries, and how contexts are tagged.',
      group: 'Communities',
      icon: 'communities',
      legacyPaths: [
        '/communities',
        '/community-contexts',
        '/community-context-tags',
      ],
    },
    studies: {
      slug: 'studies',
      title: 'Studies',
      navLabel: 'Studies',
      subtitle:
        'Study voting activity, participation, and how funny captions were rated.',
      group: 'Studies',
      icon: 'studies',
      legacyPaths: [
        '/studies',
        '/study',
        '/study-image-sets',
        '/study-image-set',
        '/study-caption-mappings',
        '/study-quick',
        '/experiments',
      ],
    },
    'humor-flavors': {
      slug: 'humor-flavors',
      title: 'Humor pipeline',
      navLabel: 'Humor Flavors',
      subtitle:
        'Humor flavors, their prompt steps, themes, and which flavors produce captions.',
      group: 'Humor Pipeline',
      icon: 'humor',
      legacyPaths: [
        '/humor-flavors',
        '/humor-flavor',
        '/humor-themes',
        '/humor-mix',
        '/humor-management',
        '/image-humor-potential-prompts',
      ],
    },
    'llm-prompt-chains': {
      slug: 'llm-prompt-chains',
      title: 'LLM prompt chains',
      navLabel: 'Prompt Chains',
      subtitle:
        'Prompt chain runs, their steps and duration, and the captions they produce.',
      group: 'LLM',
      icon: 'chains',
      legacyPaths: ['/llm-prompt-chains', '/llm-prompt-chain'],
    },
    'llm-responses': {
      slug: 'llm-responses',
      title: 'LLM models & responses',
      navLabel: 'Models & Responses',
      subtitle: 'Model responses by provider and model, with processing times.',
      group: 'LLM',
      icon: 'models',
      legacyPaths: ['/llm-responses', '/llm-models', '/llm-providers'],
    },
    moderation: {
      slug: 'moderation',
      title: 'Moderation & feedback',
      navLabel: 'Reports & Feedback',
      subtitle: 'Reported content, bug reports, and app errors over time.',
      group: 'Content Moderation',
      icon: 'moderation',
      legacyPaths: ['/reported-captions', '/reported-images', '/bug-reports'],
    },
  }

export function isConsoleSection(value: string): value is ConsoleSectionSlug {
  return (CONSOLE_SECTION_SLUGS as readonly string[]).includes(value)
}

/** Sidebar groups, in the order the original admin console listed them. */
export const CONSOLE_NAV_GROUPS: {
  label: string
  sections: ConsoleSectionSlug[]
}[] = [
  { label: 'Captions', sections: ['captions', 'caption-requests'] },
  { label: 'Images', sections: ['images'] },
  { label: 'Communities', sections: ['communities'] },
  { label: 'Studies', sections: ['studies'] },
  { label: 'Humor Pipeline', sections: ['humor-flavors'] },
  { label: 'LLM', sections: ['llm-prompt-chains', 'llm-responses'] },
  { label: 'Content Moderation', sections: ['moderation'] },
]

/** The public dashboard page that replaces a legacy admin console URL. */
export function dashboardPathForLegacy(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/'
  for (const slug of CONSOLE_SECTION_SLUGS) {
    if (
      CONSOLE_SECTIONS[slug].legacyPaths.some(
        (legacy) => path === legacy || path.startsWith(`${legacy}/`)
      )
    )
      return `/overview/${slug}`
  }
  return '/overview'
}
