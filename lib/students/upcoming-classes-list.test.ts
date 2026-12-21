// @vitest-environment jsdom
import { createElement, act, useState, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ClassCard } from '@/components/class-card'
import { UpcomingClassesList } from '@/components/students/upcoming-classes-list'
import { classLifecycleChip } from '@/lib/students/class-card-presentation'
import { groupUpcomingClasses } from '@/lib/students/upcoming-classes-view'

type S = { id: string; scheduledFor: string; status: string; sourceSlotId?: string }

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
  vi.restoreAllMocks()
})

function mount(element: ReactElement) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root?.render(element))
  return host
}

function cls(id: string, day: number, extra: Partial<S> = {}): S {
  return {
    id,
    scheduledFor: new Date(Date.UTC(2026, 11, day, 10, 0, 0)).toISOString(),
    status: 'planned',
    ...extra,
  }
}

const WED = { id: 'slot-wed', dayOfWeek: 3, startMinute: 18 * 60, durationMinutes: 25 }
const FRI = { id: 'slot-fri', dayOfWeek: 5, startMinute: 9 * 60 + 30, durationMinutes: 45 }

function weekly(slotId: string, prefix: string, count: number, firstDay = 1): S[] {
  return Array.from({ length: count }, (_, i) => cls(`${prefix}${i + 1}`, firstDay + i * 7, { sourceSlotId: slotId }))
}

/** The tab's own wiring: grouping, UI-only reveal state and the shared ClassCard. */
function Harness({ sessions }: { sessions: S[] }) {
  const [visibleBySlot, setVisibleBySlot] = useState<Record<string, number>>({})
  const view = groupUpcomingClasses(sessions, [WED, FRI], { visibleBySlot })
  return createElement(UpcomingClassesList<S>, {
    view,
    renderCard: (session: S) =>
      createElement(ClassCard, {
        variant: 'detailed',
        day: 'Fri, Dec 18',
        time: '4:00 PM',
        title: session.id,
        chip: classLifecycleChip('upcoming'),
      }),
    onShowAnother: (slotId: string, next: number) => setVisibleBySlot((prev) => ({ ...prev, [slotId]: next })),
  })
}

function titles(el: Element): string[] {
  return [...el.querySelectorAll('[data-class-card="detailed"]')].map((card) => {
    const title = card.querySelector('[class*="text-[15px]"]')
    return title?.textContent ?? ''
  })
}

function group(el: Element, slotId: string): Element {
  return el.querySelector(`[data-recurring-group="${slotId}"]`) as Element
}

function showAnother(el: Element, slotId: string): HTMLButtonElement | null {
  return el.querySelector(`[data-show-another-lesson="${slotId}"]`)
}

describe('upcoming classes list', () => {
  it('shows every booked class, with a Booked heading only when recurring schedules exist', () => {
    const booked = [cls('b1', 2), cls('b2', 5), cls('b3', 9), cls('b4', 12)]
    const only = mount(createElement(Harness, { sessions: booked }))
    expect(titles(only)).toEqual(['b1', 'b2', 'b3', 'b4'])
    expect(only.textContent).not.toContain('Booked classes')

    act(() => root?.unmount())
    only.remove()
    const mixed = mount(createElement(Harness, { sessions: [...booked, ...weekly(WED.id, 'w', 3)] }))
    expect(mixed.textContent).toContain('Booked classes')
    expect(titles(mixed)).toEqual(expect.arrayContaining(['b1', 'b2', 'b3', 'b4', 'w1']))
  })

  it('starts each schedule with exactly one card and the rule line', () => {
    const el = mount(createElement(Harness, { sessions: [...weekly(WED.id, 'w', 5), ...weekly(FRI.id, 'f', 4, 3)] }))
    expect(titles(group(el, WED.id))).toEqual(['w1'])
    expect(titles(group(el, FRI.id))).toEqual(['f1'])
    expect(group(el, WED.id).textContent).toContain('Every Wednesday · 6:00 PM · 25 min')
    expect(showAnother(el, WED.id)?.textContent).toContain('4 more')
    expect(showAnother(el, FRI.id)?.textContent).toContain('3 more')
  })

  it('reveals exactly one more class per click, in that schedule only', () => {
    const el = mount(createElement(Harness, { sessions: [...weekly(WED.id, 'w', 3), ...weekly(FRI.id, 'f', 3, 3)] }))
    act(() => showAnother(el, WED.id)?.click())
    expect(titles(group(el, WED.id))).toEqual(['w1', 'w2'])
    expect(titles(group(el, FRI.id))).toEqual(['f1'])
    act(() => showAnother(el, WED.id)?.click())
    expect(titles(group(el, WED.id))).toEqual(['w1', 'w2', 'w3'])
    expect(titles(group(el, FRI.id))).toEqual(['f1'])
  })

  it('removes the button when nothing is hidden', () => {
    const el = mount(createElement(Harness, { sessions: weekly(WED.id, 'w', 2) }))
    expect(showAnother(el, WED.id)).not.toBeNull()
    act(() => showAnother(el, WED.id)?.click())
    expect(titles(group(el, WED.id))).toEqual(['w1', 'w2'])
    expect(showAnother(el, WED.id)).toBeNull()
    expect(el.textContent).not.toContain('Show another lesson')
    const single = (act(() => root?.unmount()), el.remove(), mount(createElement(Harness, { sessions: weekly(WED.id, 'w', 1) })))
    expect(showAnother(single, WED.id)).toBeNull()
  })

  it('gives Show another lesson a taller tap target on phones and the compact height from sm up', () => {
    const el = mount(createElement(Harness, { sessions: weekly(WED.id, 'w', 3) }))
    const classes = showAnother(el, WED.id)?.className.split(/\s+/) ?? []
    expect(classes).toContain('py-2')
    expect(classes).toContain('sm:py-1')
    expect(classes).not.toContain('py-1')
  })

  it('gives every card the shared class card header', () => {
    const el = mount(createElement(Harness, { sessions: [cls('b1', 2), ...weekly(WED.id, 'w', 1)] }))
    const cards = el.querySelectorAll('[data-class-card="detailed"]')
    expect(cards).toHaveLength(2)
    for (const card of cards) expect(card.querySelector('[data-class-card-header]')).not.toBeNull()
  })

  it('renders records that share an id without a duplicate-key warning', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const twin = { ...cls('dup', 3, { sourceSlotId: WED.id }), scheduledFor: new Date(Date.UTC(2026, 11, 3, 10, 30)).toISOString() }
    const sessions = [cls('dup', 3, { sourceSlotId: WED.id }), twin, cls('solo', 6), { ...cls('solo', 6), scheduledFor: '2026-12-06T11:00:00.000Z' }]
    const visible = { [WED.id]: 5 }
    const view = groupUpcomingClasses(sessions, [WED], { visibleBySlot: visible })
    const el = mount(
      createElement(UpcomingClassesList<S>, {
        view,
        renderCard: (s: S) => createElement('span', { 'data-card': s.id }, s.id),
        onShowAnother: () => {},
      }),
    )
    expect(el.querySelectorAll('[data-card="dup"]')).toHaveLength(2)
    expect(el.querySelectorAll('[data-card="solo"]')).toHaveLength(2)
    const warned = errors.mock.calls.some((args) => String(args[0]).includes('same key'))
    expect(warned).toBe(false)
  })
})
