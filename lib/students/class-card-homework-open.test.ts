// @vitest-environment jsdom
import { createElement, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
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

describe('homework review row on a class card', () => {
  it('shows a quiet icon row and opens the review sheet from Open', async () => {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    await act(async () => {
      root?.render(
        createElement(HomeworkReviewPanel, {
          studentId: 'stu_card',
          sessionId: 'class-card',
          assignmentId: 'hwa_card',
          label: 'Page 12',
          canAddToClass: true,
        }),
      )
    })
    expect(host.textContent).toContain('Review homework: Page 12')
    expect(host.querySelector('svg')).not.toBeNull()
    expect(host.textContent).not.toContain('HOMEWORK REVIEW')
    expect(document.querySelector('[role="dialog"]')).toBeNull()

    const open = [...host.querySelectorAll('button')].find((button) => button.textContent === 'Open')
    expect(open).toBeDefined()
    await act(async () => {
      open?.click()
    })
    const sheet = document.querySelector('[role="dialog"]')
    expect(sheet).not.toBeNull()
    expect(sheet?.textContent).toContain('Homework review')
  })
})
