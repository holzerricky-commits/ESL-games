// @vitest-environment jsdom
import { createElement, act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ReadingCheckPrepareGlanceLink } from '@/components/books/reading-check-prepare-glance-link'
import { ClassCardHomeworkButton } from '@/components/class-card-icons'
import { ClassCardMenu } from '@/components/class-card-menu'
import { HomeworkReviewPanel } from '@/components/students/homework-review-panel'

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

async function mount(element: ReactElement) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => {
    root?.render(element)
  })
  return host
}

/** Radix menus open on Enter/Space/ArrowDown from the trigger. */
async function openMenu(trigger: Element | null) {
  await act(async () => {
    trigger?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  })
}

function menuItems() {
  return [...document.querySelectorAll('[role="menuitem"]')] as HTMLElement[]
}

describe('class card "..." menu', () => {
  it('lists Cancel class and runs its handler', async () => {
    const onSelect = vi.fn()
    const el = await mount(
      createElement(ClassCardMenu, {
        items: [{ id: 'cancel', label: 'Cancel class', destructive: true, onSelect }],
      }),
    )
    const trigger = el.querySelector('button[aria-label="More class actions"]')
    expect(trigger).not.toBeNull()
    expect(document.querySelector('[role="menu"]')).toBeNull()
    await openMenu(trigger)
    const items = menuItems()
    expect(items.map((item) => item.textContent)).toEqual(['Cancel class'])
    await act(async () => {
      items[0].click()
    })
    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('offers Reopen class for a cancelled class', async () => {
    const onSelect = vi.fn()
    const el = await mount(
      createElement(ClassCardMenu, { items: [{ id: 'reopen', label: 'Reopen class', onSelect }] }),
    )
    await openMenu(el.querySelector('button'))
    expect(menuItems().map((item) => item.textContent)).toEqual(['Reopen class'])
  })

  it('does not run a disabled item', async () => {
    const onSelect = vi.fn()
    const el = await mount(
      createElement(ClassCardMenu, {
        items: [{ id: 'cancel', label: 'Cancel class', disabled: true, onSelect }],
      }),
    )
    await openMenu(el.querySelector('button'))
    const [item] = menuItems()
    expect(item.getAttribute('aria-disabled') ?? item.getAttribute('data-disabled')).not.toBeNull()
    await act(async () => {
      item.click()
    })
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('renders nothing when there are no items', async () => {
    const el = await mount(createElement(ClassCardMenu, { items: [] }))
    expect(el.querySelector('button')).toBeNull()
  })
})

describe('class card homework icon', () => {
  it('is hidden when the class has no homework', async () => {
    const el = await mount(createElement(ClassCardHomeworkButton, { studentId: 's', items: [], onOpen: vi.fn() }))
    expect(el.querySelector('button')).toBeNull()
  })

  it('is icon only and opens the one assignment directly', async () => {
    const onOpen = vi.fn()
    const el = await mount(
      createElement(ClassCardHomeworkButton, {
        studentId: 's',
        items: [{ assignmentId: 'hwa_one', label: 'Page 12' }],
        onOpen,
      }),
    )
    const button = el.querySelector('button')
    expect(button?.getAttribute('aria-label')).toBe('Homework')
    expect(button?.textContent).toBe('')
    expect(button?.querySelector('svg')).not.toBeNull()
    await act(async () => {
      button?.click()
    })
    expect(onOpen).toHaveBeenCalledWith('hwa_one')
    expect(document.querySelector('[role="menu"]')).toBeNull()
  })

  it('shows a picker for several assignments and opens the chosen one', async () => {
    const onOpen = vi.fn()
    const el = await mount(
      createElement(ClassCardHomeworkButton, {
        studentId: 's',
        items: [
          { assignmentId: 'hwa_one', label: 'Page 12' },
          { assignmentId: 'hwa_two', label: 'Workbook 4' },
        ],
        onOpen,
      }),
    )
    const button = el.querySelector('button')
    expect(button?.textContent).toBe('2')
    await openMenu(button)
    const items = menuItems()
    expect(items).toHaveLength(2)
    expect(items[0].textContent).toContain('Page 12')
    expect(items[1].textContent).toContain('Workbook 4')
    await act(async () => {
      items[1].click()
    })
    expect(onOpen).toHaveBeenCalledWith('hwa_two')
  })

  it('opens the real review sheet as a modal with no card row', async () => {
    await mount(
      createElement(HomeworkReviewPanel, {
        studentId: 'stu_card',
        sessionId: 'class-card',
        assignmentId: 'hwa_card',
        label: 'Page 12',
        canAddToClass: true,
        showRow: false,
        open: true,
        onOpenChange: vi.fn(),
      }),
    )
    const sheet = document.querySelector('[role="dialog"]')
    expect(sheet).not.toBeNull()
    expect(sheet?.textContent).toContain('Homework review')
    expect(host?.textContent).not.toContain('Review homework')
  })
})

describe('class card reading checks icon', () => {
  it('is hidden without a book and unit', async () => {
    const el = await mount(createElement(ReadingCheckPrepareGlanceLink, { bookId: 'b', unitId: '', onOpen: vi.fn() }))
    expect(el.querySelector('button')).toBeNull()
    expect(el.querySelector('a')).toBeNull()
  })

  it('is icon only, calls onOpen instead of navigating, and starts grey', async () => {
    const onOpen = vi.fn()
    const el = await mount(
      createElement(ReadingCheckPrepareGlanceLink, { bookId: 'b', unitId: 'u', studentId: 's', onOpen }),
    )
    const button = el.querySelector('button')
    expect(button).not.toBeNull()
    expect(button?.textContent).toBe('')
    expect(button?.querySelector('svg')).not.toBeNull()
    expect(button?.getAttribute('aria-label')).toContain('Reading checks')
    expect(button?.className).toContain('text-muted-foreground')
    expect(el.querySelector('a')).toBeNull()
    await act(async () => {
      button?.click()
    })
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('keeps the text link when no onOpen is given', async () => {
    const fetchMock = vi.fn((url: string) =>
      Promise.resolve({
        json: () =>
          Promise.resolve(url.includes('/checks') ? { ok: true, packs: [] } : { ok: true, stories: [] }),
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const el = await mount(
      createElement(ReadingCheckPrepareGlanceLink, { bookId: 'b', unitId: 'u', studentId: 's', classSessionId: 'c' }),
    )
    // No story for this unit, so the link has nothing to say and renders nothing.
    expect(el.querySelector('button')).toBeNull()
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
  })
})
