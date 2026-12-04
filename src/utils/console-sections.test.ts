import { describe, expect, it } from 'vitest'
import {
  CONSOLE_NAV_GROUPS,
  CONSOLE_SECTION_SLUGS,
  dashboardPathForLegacy,
  isConsoleSection,
} from './console-sections'

describe('console section registry', () => {
  it('lists every section exactly once in the sidebar', () => {
    const listed = CONSOLE_NAV_GROUPS.flatMap((group) => group.sections)
    expect([...listed].sort()).toEqual([...CONSOLE_SECTION_SLUGS].sort())
  })

  it('recognizes only known sections', () => {
    expect(isConsoleSection('captions')).toBe(true)
    expect(isConsoleSection('users')).toBe(false)
    expect(isConsoleSection('__proto__')).toBe(false)
  })

  it.each([
    ['/captions', '/overview/captions'],
    ['/caption/0b5d', '/overview/captions'],
    ['/caption-requests', '/overview/caption-requests'],
    ['/caption-request/42', '/overview/caption-requests'],
    ['/caption-jobs', '/overview/caption-requests'],
    ['/images/user-uploaded', '/overview/images'],
    ['/image-categories', '/overview/images'],
    ['/communities', '/overview/communities'],
    ['/study/wizard', '/overview/studies'],
    ['/study-quick', '/overview/studies'],
    ['/humor-flavor/3/steps', '/overview/humor-flavors'],
    ['/humor-mix/', '/overview/humor-flavors'],
    ['/llm-prompt-chain/7', '/overview/llm-prompt-chains'],
    ['/llm-models', '/overview/llm-responses'],
    ['/bug-reports', '/overview/moderation'],
    ['/users', '/overview'],
    ['/demographics/answers', '/overview'],
    ['/sign-in', '/overview'],
    ['/captionsx', '/overview'],
  ])('sends the legacy %s page to %s', (legacy, destination) => {
    expect(dashboardPathForLegacy(legacy)).toBe(destination)
  })
})
