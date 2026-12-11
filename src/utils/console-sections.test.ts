import { describe, expect, it } from 'vitest'
import {
  CONSOLE_NAV_GROUPS,
  CONSOLE_SECTION_SLUGS,
  CONSOLE_SECTIONS,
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

  it('links each summary to a workspace page', () => {
    for (const slug of CONSOLE_SECTION_SLUGS) {
      expect(CONSOLE_SECTIONS[slug].workspacePath).toMatch(/^\/[a-z-]+$/)
    }
  })
})
