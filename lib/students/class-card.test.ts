// @vitest-environment jsdom
import { createElement, act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ClassCard, ClassCardPlanList } from '@/components/class-card'
import { listClassCardPlanRows } from '@/lib/students/class-card-plan'
import { classLifecycleChip, classOutcomeChip } from '@/lib/students/class-card-presentation'
import type { ClassPlanItem } from '@/lib/students/class-plan-item'

let root: Root | null = null
let host: HTMLDivElement | null = null

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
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

function item(id: string, label: string, extra: Partial<ClassPlanItem> = {}): ClassPlanItem {
  return { id, label, source: 'teacher', status: 'not_started', ...extra }
}

function planRows(items: ClassPlanItem[], status = 'planned') {
  return listClassCardPlanRows({ status, planItems: items })
}

const PLAN: ClassPlanItem[] = [
  item('plan-a', 'Story'),
  {
    id: 'hwr_hwa_one',
    label: 'Page 12',
    source: 'homework_review',
    status: 'not_started',
    homeworkAssignmentId: 'hwa_one',
  },
  item('plan-added', 'Practise past tense', { source: 'ai', homeworkSuggestionId: 'hwg_added001' }),
  item('plan-carried', 'Unfinished song', { carriedFromSessionId: 'class-earlier' }),
]

function renderPlan(
  onRemove = vi.fn(),
  renderHomework = vi.fn((row: { homeworkReviewAssignmentId?: string; label: string }) =>
    createElement('button', { type: 'button', 'data-open': row.homeworkReviewAssignmentId }, 'Open'),
  ),
) {
  const el = mount(
    createElement(ClassCardPlanList, {
      rows: planRows(PLAN),
      heading: 'Planned for today',
      onRemove,
      renderHomework,
    }),
  )
  return { el, onRemove, renderHomework }
}

describe('compact class card', () => {
  it('shows identity, chip, meta and actions, and no plan', () => {
    const el = mount(
      createElement(ClassCard, {
        variant: 'compact',
        avatar: createElement('span', { 'data-avatar': '' }, 'LC'),
        title: createElement('a', null, 'Lina Chen'),
        chip: classLifecycleChip('starting'),
        meta: '4:00 PM · 45 min · Unit 3',
        actions: createElement('button', { type: 'button' }, 'Enter'),
      }),
    )
    expect(el.querySelector('[data-class-card="compact"]')).not.toBeNull()
    expect(el.querySelector('[data-avatar]')).not.toBeNull()
    expect(el.textContent).toContain('Lina Chen')
    expect(el.textContent).toContain('Soon')
    expect(el.textContent).toContain('4:00 PM · 45 min · Unit 3')
    expect(el.textContent).toContain('Enter')
    expect(el.textContent).not.toContain('Planned for')
  })

  it('wraps a long meta line instead of cutting it off, so the countdown stays readable', () => {
    const meta = '6:00 PM · 45 min · Class 16 · In 5h 4min'
    const el = mount(
      createElement(ClassCard, {
        variant: 'compact',
        avatar: createElement('span', null, 'LC'),
        title: 'Lina Chen',
        chip: classLifecycleChip('upcoming'),
        meta,
      }),
    )
    const line = [...el.querySelectorAll('p')].find((p) => p.textContent === meta)
    expect(line).toBeDefined()
    expect(line?.className).toContain('break-words')
    expect(line?.className).not.toContain('truncate')
  })

  function compactWithPlan(items: ClassPlanItem[], status = 'planned', onRemove = vi.fn()) {
    const rows = planRows(items, status).filter((row) => !row.homeworkReviewAssignmentId)
    const el = mount(
      createElement(
        ClassCard,
        {
          variant: 'compact',
          avatar: createElement('span', null, 'LC'),
          title: 'Lina Chen',
          chip: classLifecycleChip('upcoming', status),
          meta: '4:00 PM · 45 min',
          actions: createElement('button', { type: 'button', 'data-action': '' }, 'Prepare'),
        },
        createElement(ClassCardPlanList, {
          rows,
          heading: 'Planned for today',
          onRemove,
          renderHomework: () => null,
        }),
      ),
    )
    return { el, onRemove }
  }

  it('shows the plan under the class info and before the actions', () => {
    const { el } = compactWithPlan(PLAN)
    const text = el.querySelector('[data-class-card="compact"]')?.textContent ?? ''
    expect(text).toContain('Planned for today')
    expect(text.indexOf('4:00 PM · 45 min')).toBeLessThan(text.indexOf('Planned for today'))
    expect(text.indexOf('Planned for today')).toBeLessThan(text.indexOf('Prepare'))
    const rows = [...el.querySelectorAll('li')].map((li) => li.textContent?.trim())
    expect(rows).toEqual(['Story', 'Practise past tense', 'Unfinished song · carried over'])
  })

  it('removes only an added activity from a compact card', () => {
    const { el, onRemove } = compactWithPlan(PLAN)
    const buttons = el.querySelectorAll('button[aria-label^="Remove"]')
    expect(buttons).toHaveLength(1)
    act(() => (buttons[0] as HTMLButtonElement).click())
    expect(onRemove.mock.calls[0]?.[0]).toMatchObject({ id: 'plan-added' })
  })

  it('shows nothing extra when the plan is empty', () => {
    const { el } = compactWithPlan([])
    expect(el.textContent).not.toContain('Planned for')
    expect(el.querySelector('ul')).toBeNull()
  })

  it('dims a cancelled class and omits the action area when there are no actions', () => {
    const el = mount(
      createElement(ClassCard, {
        variant: 'compact',
        muted: true,
        avatar: null,
        title: 'Lina Chen',
        chip: classLifecycleChip('cancelled'),
        meta: '4:00 PM',
      }),
    )
    expect(el.querySelector('article')?.className).toContain('opacity-55')
    expect(el.querySelector('button')).toBeNull()
    expect(el.textContent).toContain('Cancelled')
  })
})

describe('detailed class card', () => {
  function detailedCard() {
    return mount(
      createElement(
        ClassCard,
        {
          variant: 'detailed',
          day: 'Sun, Dec 20',
          time: '4:00 PM',
          duration: '45 min',
          title: 'Wonders 2 · Class 14',
          chip: classLifecycleChip('upcoming'),
          meta: 'Unit 3 · Story 2 · Prepared · Trial',
          icons: createElement('button', { type: 'button', 'aria-label': 'Homework' }),
          actions: createElement('button', { type: 'button' }, 'Enter'),
          menu: createElement('button', { type: 'button', 'aria-label': 'More class actions' }),
          primary: createElement('button', { type: 'button' }, 'Prepare'),
        },
        createElement('p', null, 'PLAN SLOT'),
      ),
    )
  }

  it('groups the date, title, status, controls and plan in one card', () => {
    const card = detailedCard().querySelector('[data-class-card="detailed"]')
    expect(card).not.toBeNull()
    for (const text of [
      'Sun, Dec 20',
      '4:00 PM',
      '45 min',
      'Wonders 2 · Class 14',
      'Planned',
      'Unit 3 · Story 2 · Prepared · Trial',
      'PLAN SLOT',
    ]) {
      expect(card?.textContent).toContain(text)
    }
  })

  it('orders controls icons, Enter, menu, then Prepare at the far right, with no Preview', () => {
    const el = detailedCard()
    const order = [...el.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(order).toEqual(['Homework', 'Enter', 'More class actions', 'Prepare'])
    expect(el.textContent).not.toContain('Preview')
  })

  it('puts the title first and the day, time, duration and details below it', () => {
    const text = detailedCard().querySelector('[data-class-card="detailed"]')?.textContent ?? ''
    const title = text.indexOf('Wonders 2 · Class 14')
    const when = text.indexOf('Sun, Dec 20 · 4:00 PM · 45 min')
    const details = text.indexOf('Unit 3 · Story 2 · Prepared · Trial')
    expect(title).toBeGreaterThanOrEqual(0)
    expect(when).toBeGreaterThan(title)
    expect(details).toBeGreaterThan(when)
  })

  it('renders no controls when none are given', () => {
    const el = mount(
      createElement(ClassCard, {
        variant: 'detailed',
        day: 'Sun, Dec 20',
        time: '4:00 PM',
        title: 'Class 1',
        chip: classLifecycleChip('upcoming'),
      }),
    )
    expect(el.querySelector('button')).toBeNull()
  })
})
describe('class plan list', () => {
  it('keeps plan order and shows normal, homework, added and carried rows once each', () => {
    const { el } = renderPlan()
    const rows = [...el.querySelectorAll('li')].map((li) => li.textContent?.trim())
    expect(rows).toEqual(['Story', 'Open', 'Practise past tense', 'Unfinished song · carried over'])
    expect(el.textContent).toContain('Planned for today')
  })

  it('hands homework rows to the existing review slot with their assignment', () => {
    const { el, renderHomework } = renderPlan()
    expect(renderHomework).toHaveBeenCalledTimes(1)
    expect(renderHomework.mock.calls[0]?.[0]).toMatchObject({ homeworkReviewAssignmentId: 'hwa_one', label: 'Page 12' })
    expect(el.querySelector('[data-open="hwa_one"]')?.textContent).toBe('Open')
  })

  it('removes only an added activity, not a carried or ordinary row', () => {
    const { el, onRemove } = renderPlan()
    const removeButtons = el.querySelectorAll('button[aria-label^="Remove"]')
    expect(removeButtons).toHaveLength(1)
    expect(removeButtons[0]?.getAttribute('aria-label')).toBe('Remove Practise past tense from this class')
    act(() => {
      ;(removeButtons[0] as HTMLButtonElement).click()
    })
    expect(onRemove).toHaveBeenCalledTimes(1)
    expect(onRemove.mock.calls[0]?.[0]).toMatchObject({ id: 'plan-added' })
  })

  it('shows no remove control on a class that has started', () => {
    const el = mount(
      createElement(ClassCardPlanList, {
        rows: planRows(PLAN, 'in_progress'),
        heading: 'Planned for today',
        onRemove: vi.fn(),
        renderHomework: () => null,
      }),
    )
    expect(el.querySelector('button[aria-label^="Remove"]')).toBeNull()
  })

  it('renders nothing for an empty plan', () => {
    const el = mount(
      createElement(ClassCardPlanList, { rows: [], heading: 'x', renderHomework: () => null }),
    )
    expect(el.textContent).toBe('')
  })

  it('flows into two columns only for longer plans', () => {
    const short = mount(
      createElement(ClassCardPlanList, { rows: planRows(PLAN.slice(0, 2)), heading: 'x', renderHomework: () => null }),
    )
    expect(short.querySelector('ul')?.className).not.toContain('xl:grid-cols-2')
    act(() => root?.unmount())
    host?.remove()
    const long = mount(
      createElement(ClassCardPlanList, { rows: planRows(PLAN), heading: 'x', renderHomework: () => null }),
    )
    expect(long.querySelector('ul')?.className).toContain('xl:grid-cols-2')
  })
})

describe('ended class card', () => {
  const ended = (children?: ReactElement) =>
    createElement(
      ClassCard,
      {
        variant: 'ended',
        day: 'Fri, Dec 18',
        time: '4:15 PM',
        duration: '45 min',
        title: 'Wonders 2 · Class 14',
        chip: classOutcomeChip('completed'),
        invoice: createElement('span', null, 'INV-12'),
        meta: 'Ended 5:02 PM · 4 of 5 planned done',
      },
      children,
    )

  it('shows title, outcome, invoice and one secondary line with no action buttons', () => {
    const el = mount(ended(createElement('p', null, 'HISTORY')))
    for (const text of [
      'Wonders 2 · Class 14',
      'Completed',
      'INV-12',
      'Fri, Dec 18 · 4:15 PM · 45 min · Ended 5:02 PM · 4 of 5 planned done',
    ]) {
      expect(el.textContent).toContain(text)
    }
    expect(el.querySelectorAll('button')).toHaveLength(1)
    expect(el.textContent).not.toContain('Prepare')
    expect(el.textContent).not.toContain('Enter')
    expect(el.textContent).not.toContain('HISTORY')
  })

  it('puts the title first and the date line below it, like an upcoming class', () => {
    const text = mount(ended(createElement('p', null, 'HISTORY'))).querySelector('[data-class-card="ended"]')?.textContent ?? ''
    expect(text.indexOf('Wonders 2 · Class 14')).toBeLessThan(text.indexOf('Fri, Dec 18'))
  })

  it('uses the same header structure and classes as an upcoming card', () => {
    const upcoming = mount(
      createElement(ClassCard, {
        variant: 'detailed',
        day: 'Sun, Dec 20',
        time: '4:00 PM',
        duration: '45 min',
        title: 'Wonders 2 · Class 14',
        chip: classLifecycleChip('upcoming'),
      }),
    )
    const upcomingHeader = upcoming.querySelector('[data-class-card-header]') as HTMLElement
    const upcomingHeaderClass = upcomingHeader.className
    const upcomingSpanClasses = [...upcomingHeader.querySelectorAll('span')].map((node) => node.className)
    const upcomingRowClass = upcoming.querySelector('article')?.className ?? ''
    act(() => root?.unmount())
    host?.remove()

    const el = mount(ended())
    const endedHeader = el.querySelector('[data-class-card-header]') as HTMLElement
    expect(endedHeader).not.toBeNull()
    expect(endedHeader.className).toBe(upcomingHeaderClass)
    const endedSpanClasses = [...endedHeader.querySelectorAll('span')].map((node) => node.className)
    // Title and secondary-line styling are shared.
    const typography = upcomingSpanClasses.filter((c) => c.includes('text-[15px]') || c.includes('text-[13px]'))
    expect(typography.length).toBeGreaterThanOrEqual(2)
    for (const cls of typography) expect(endedSpanClasses).toContain(cls)
    // Same row padding.
    expect(upcomingRowClass).toContain('px-3 py-3.5 sm:px-4')
    expect(el.querySelector('button')?.className).toContain('px-3 py-3.5 sm:px-4')
  })
  it('keeps the expand control on the right, in the controls slot', () => {
    const header = mount(ended()).querySelector('[data-class-card-header]') as HTMLElement
    const last = header.lastElementChild as HTMLElement
    expect(last.querySelector('svg')).not.toBeNull()
    expect(header.firstElementChild?.contains(last)).toBe(false)
  })

  it('expands and collapses the history', () => {
    const el = mount(ended(createElement('p', null, 'HISTORY')))
    const trigger = el.querySelector('button') as HTMLButtonElement
    act(() => trigger.click())
    expect(el.textContent).toContain('HISTORY')
    act(() => trigger.click())
    expect(el.textContent).not.toContain('HISTORY')
  })

  it('shows each plan outcome and homework access when expanded', () => {
    const items: ClassPlanItem[] = [
      item('a', 'Story', { status: 'completed' }),
      item('b', 'Song', { status: 'skipped', skipDisposition: 'revisit_later' }),
      item('c', 'Quiz', { status: 'not_reached' }),
      {
        id: 'hwr_hwa_one',
        label: 'Page 12',
        source: 'homework_review',
        status: 'completed',
        homeworkAssignmentId: 'hwa_one',
      },
    ]
    const el = mount(
      ended(
        createElement(ClassCardPlanList, {
          rows: planRows(items, 'completed'),
          heading: 'Plan',
          showOutcomes: true,
          renderHomework: () => createElement('button', { type: 'button', 'data-open': 'hwa_one' }, 'Open'),
        }),
      ),
    )
    act(() => (el.querySelector('button') as HTMLButtonElement).click())
    const rows = [...el.querySelectorAll('li')].map((li) => li.textContent?.trim())
    expect(rows).toEqual(['StoryDone', 'SongSkipped · revisit later', 'QuizNot reached', 'Open'])
    expect(el.querySelector('[data-open="hwa_one"]')).not.toBeNull()
  })
})
