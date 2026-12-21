import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PrepSessionCapsule } from '@/components/students/prep-session-capsule'

function source(relative: string): string {
  return readFileSync(path.resolve(__dirname, '../..', relative), 'utf8')
}

describe('homework review stays in teacher-operated classroom chrome', () => {
  const live = {
    mode: 'live' as const,
    bookOpen: true,
    timerLabel: '12:00',
    timerSuffix: 'left',
    onEnd: () => {},
    onMoveInstead: () => {},
    onCancelClass: () => {},
  }

  it('shows the homework action next to End while the book is open', () => {
    const html = renderToStaticMarkup(
      createElement(PrepSessionCapsule, {
        ...live,
        extraActions: createElement('button', { type: 'button' }, 'Homework Review'),
      }),
    )
    expect(html).toContain('Homework Review')
    expect(html.indexOf('Homework Review')).toBeLessThan(html.indexOf('End class'))
    expect(html).toContain('aria-label="Live class"')
  })

  it('shows no homework action when the class has none', () => {
    const html = renderToStaticMarkup(createElement(PrepSessionCapsule, live))
    expect(html).not.toContain('Homework')
  })

  it('does not put homework inside the student-facing book or the WELCOME desk', () => {
    expect(source('components/students/welcome-class-steps.tsx')).not.toMatch(/homework/i)
    expect(source('components/students/simple-book-launch-shell.tsx')).not.toMatch(/HomeworkReview/)
    expect(source('components/students/fullscreen-book-overlay/fullscreen-book-overlay-view.tsx')).not.toMatch(
      /HomeworkReview/,
    )
  })
})

describe('Escape closes only the homework sheet', () => {
  it('marks the existing review sheet as a book-overlay modal', () => {
    const panel = source('components/students/homework-review-panel.tsx')
    expect(panel).toMatch(/<SheetContent[^>]*data-book-overlay-modal=""/)
  })

  it('marks the multi-assignment selector as a book-overlay modal', () => {
    const control = source('components/students/classroom-homework-review.tsx')
    expect(control).toMatch(/<DropdownMenuContent[^>]*data-book-overlay-modal=""/)
  })

  it('makes the book overlay ignore Escape (and tool shortcuts) while such a modal is open', () => {
    const hook = source('components/students/fullscreen-book-overlay/hooks/useBookOverlayKeyboardShortcuts.ts')
    const escapeBlock = hook.indexOf("if (key === 'Escape') {")
    expect(escapeBlock).toBeGreaterThan(-1)
    const firstGuard = hook.indexOf("document.querySelector('[data-book-overlay-modal]')", escapeBlock)
    const firstAction = hook.indexOf('cancelBoardLinkPlacement', escapeBlock)
    expect(firstGuard).toBeGreaterThan(escapeBlock)
    expect(firstGuard).toBeLessThan(firstAction)
    expect(source('components/students/student-fullscreen-map-route-client.tsx')).toContain('[data-book-overlay-modal]')
    expect(source('components/students/simple-book-launch-shell.tsx')).toContain('[data-book-overlay-modal]')
  })
})

describe('END CLASS stays the confirmation boundary', () => {
  it('reads the saved plan when the end dialog opens', () => {
    const timer = source('components/students/class-session-map-timer.tsx')
    expect(timer).toContain('latestClassPlanItems(studentId, session)')
  })

  it('classroom homework code never records a homework result or plan outcome', () => {
    for (const file of [
      'components/students/classroom-homework-review.tsx',
      'lib/students/classroom-homework-review.ts',
    ]) {
      const text = source(file)
      expect(text).not.toMatch(/commitHomeworkReview|commitHomeworkWrap|saveClassPlanItemOutcomes|commitContentProgress/)
    }
  })

  it('keeps the Dashboard and Classes homework access on the same review sheet', () => {
    expect(source('components/dashboard-homework-to-review.tsx')).toContain('HomeworkReviewPanel')
    expect(source('components/students/tabs/student-classes-tab.tsx')).toContain('HomeworkReviewPanel')
    expect(source('components/students/classroom-homework-review.tsx')).toContain('HomeworkReviewPanel')
  })
})
