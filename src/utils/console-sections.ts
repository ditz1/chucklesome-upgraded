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
  workspacePath: string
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
      workspacePath: '/captions',
    },
    'caption-requests': {
      slug: 'caption-requests',
      title: 'Caption requests',
      navLabel: 'Caption Requests',
      subtitle:
        'Who is asking for captions, for which images, and how many come back.',
      group: 'Captions',
      icon: 'requests',
      workspacePath: '/caption-requests',
    },
    images: {
      slug: 'images',
      title: 'Images',
      navLabel: 'Images',
      subtitle:
        'Public image uploads, common-use categories, and the most captioned images.',
      group: 'Images',
      icon: 'images',
      workspacePath: '/images',
    },
    communities: {
      slug: 'communities',
      title: 'Communities',
      navLabel: 'Communities',
      subtitle:
        'Communities, their context entries, and how contexts are tagged.',
      group: 'Communities',
      icon: 'communities',
      workspacePath: '/communities',
    },
    studies: {
      slug: 'studies',
      title: 'Studies',
      navLabel: 'Studies',
      subtitle:
        'Study voting activity, participation, and how funny captions were rated.',
      group: 'Studies',
      icon: 'studies',
      workspacePath: '/studies',
    },
    'humor-flavors': {
      slug: 'humor-flavors',
      title: 'Humor pipeline',
      navLabel: 'Humor Flavors',
      subtitle:
        'Humor flavors, their prompt steps, themes, and which flavors produce captions.',
      group: 'Humor Pipeline',
      icon: 'humor',
      workspacePath: '/humor-flavors',
    },
    'llm-prompt-chains': {
      slug: 'llm-prompt-chains',
      title: 'LLM prompt chains',
      navLabel: 'Prompt Chains',
      subtitle:
        'Prompt chain runs, their steps and duration, and the captions they produce.',
      group: 'LLM',
      icon: 'chains',
      workspacePath: '/llm-prompt-chains',
    },
    'llm-responses': {
      slug: 'llm-responses',
      title: 'LLM models & responses',
      navLabel: 'Models & Responses',
      subtitle: 'Model responses by provider and model, with processing times.',
      group: 'LLM',
      icon: 'models',
      workspacePath: '/llm-responses',
    },
    moderation: {
      slug: 'moderation',
      title: 'Moderation & feedback',
      navLabel: 'Reports & Feedback',
      subtitle: 'Reported content, bug reports, and app errors over time.',
      group: 'Content Moderation',
      icon: 'moderation',
      workspacePath: '/reported-captions',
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
