// @vitest-environment jsdom
import { createElement, act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('@/components/students/homework-review-panel', () => ({
  HomeworkReviewPanel: () => null,
}))

import {
  ClassroomHomeworkReviewControl,
  ClassroomHomeworkReviewSheet,
} from '@/components/students/classroom-homework-review'
import type { ClassroomHomeworkReviewItem } from '@/lib/students/classroom-homework-review'

const ONE: ClassroomHomeworkReviewItem[] = [
  { assignmentId: 'hwa_class-a', planItemId: 'hwr_hwa_class-a', label: 'Unit 3 vocabulary' },
]
const TWO: ClassroomHomeworkReviewItem[] = [
  ...ONE,
  { assignmentId: 'hwa_class-b', planItemId: 'hwr_hwa_class-b', label: 'Write three sentences' },
]

let root: Root | null = null
let host: HTMLDivElement | null = null

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = ResizeObserverStub
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
})

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
})

function mount(element: ReactElement) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root?.render(element))
  return host
}

describe('classroom homework review control', () => {
  it('shows no button when the class has no homework review items', () => {
    const el = mount(
      createElement(ClassroomHomeworkReviewControl, { studentId: 's1', items: [], onOpen: () => {}, className: 'chip' }),
    )
    expect(el.querySelector('button')).toBeNull()
    expect(el.textContent).toBe('')
  })

  it('opens the one assignment directly', () => {
    const onOpen = vi.fn()
    const el = mount(
      createElement(ClassroomHomeworkReviewControl, { studentId: 's1', items: ONE, onOpen, className: 'chip' }),
    )
    const button = el.querySelector('button')
    expect(button?.textContent).toBe('Homework Review')
    expect(button?.getAttribute('aria-haspopup')).toBeNull()
    act(() => button?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onOpen).toHaveBeenCalledWith('hwa_class-a')
  })

  it('shows one Homework button with a count and opens the chosen assignment from a selector', async () => {
    const onOpen = vi.fn()
    const el = mount(
      createElement(ClassroomHomeworkReviewControl, { studentId: 's1', items: TWO, onOpen, className: 'chip' }),
    )
    const buttons = el.querySelectorAll('button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0]?.textContent).toBe('Homework · 2')
    expect(onOpen).not.toHaveBeenCalled()

    await act(async () => {
      buttons[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })

    const menu = document.querySelector('[data-book-overlay-modal]')
    expect(menu).not.toBeNull()
    const rows = Array.from(document.querySelectorAll('[role="menuitem"]'))
    expect(rows).toHaveLength(2)
    expect(rows[0]?.textContent).toContain('Unit 3 vocabulary')
    expect(rows[1]?.textContent).toContain('Write three sentences')
    expect(rows[1]?.textContent).toContain('Open')
    expect(rows[1]?.textContent).toContain('No work yet')

    await act(async () => {
      rows[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onOpen).toHaveBeenCalledWith('hwa_class-b')
  })
})

describe('classroom homework review sheet', () => {
  it('renders nothing until an assignment is chosen, or when it is not on this class', () => {
    expect(
      ClassroomHomeworkReviewSheet({ studentId: 's1', sessionId: 'c1', items: TWO, assignmentId: null, onClose: () => {} }),
    ).toBeNull()
    expect(
      ClassroomHomeworkReviewSheet({
        studentId: 's1',
        sessionId: 'c1',
        items: TWO,
        assignmentId: 'hwa_other',
        onClose: () => {},
      }),
    ).toBeNull()
  })

  it('opens the existing review sheet for the right student, class, and assignment', () => {
    const onClose = vi.fn()
    const onChanged = vi.fn()
    const element = ClassroomHomeworkReviewSheet({
      studentId: 's1',
      sessionId: 'class-live',
      items: TWO,
      assignmentId: 'hwa_class-b',
      onClose,
      onChanged,
    }) as ReactElement<{
      studentId: string
      sessionId: string
      assignmentId: string
      label: string
      open: boolean
      showRow: boolean
      canAddToClass?: boolean
      onOpenChange: (open: boolean) => void
      onChanged?: () => void
    }>
    expect(element.props).toMatchObject({
      studentId: 's1',
      sessionId: 'class-live',
      assignmentId: 'hwa_class-b',
      label: 'Write three sentences',
      open: true,
      showRow: false,
    })
    expect(element.props.canAddToClass).toBeUndefined()
    expect(element.props.onChanged).toBe(onChanged)
    element.props.onOpenChange(true)
    expect(onClose).not.toHaveBeenCalled()
    element.props.onOpenChange(false)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
