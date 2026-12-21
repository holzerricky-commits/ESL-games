import { describe, expect, it } from 'vitest'
import { classRowKey, formatRecurringRuleLine, groupUpcomingClasses } from '@/lib/students/upcoming-classes-view'

type S = { id: string; scheduledFor: string; status: string; sourceSlotId?: string }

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

describe('recurring rule line', () => {
  it('names the weekday, time and length', () => {
    expect(formatRecurringRuleLine(WED)).toBe('Every Wednesday · 6:00 PM · 25 min')
    expect(formatRecurringRuleLine(FRI)).toBe('Every Friday · 9:30 AM · 45 min')
  })

  it('handles midnight and noon', () => {
    expect(formatRecurringRuleLine({ dayOfWeek: 0, startMinute: 0, durationMinutes: 30 })).toBe(
      'Every Sunday · 12:00 AM · 30 min',
    )
    expect(formatRecurringRuleLine({ dayOfWeek: 6, startMinute: 12 * 60, durationMinutes: 60 })).toBe(
      'Every Saturday · 12:00 PM · 60 min',
    )
  })
})

describe('recurring rule line in the teacher zone', () => {
  const now = new Date('2026-12-20T12:00:00.000Z')
  const zones = { studentTimeZone: 'Asia/Shanghai', deviceTimeZone: 'Europe/Paris', now }

  it('shows the time the class cards show, not the student-zone time', () => {
    const friEvening = { dayOfWeek: 5, startMinute: 20 * 60 + 30, durationMinutes: 60 }
    expect(formatRecurringRuleLine(friEvening, zones)).toBe('Every Friday · 1:30 PM · 60 min')
  })

  it('moves the weekday when the zones cross midnight', () => {
    const monEarly = { dayOfWeek: 1, startMinute: 2 * 60, durationMinutes: 45 }
    expect(formatRecurringRuleLine(monEarly, zones)).toBe('Every Sunday · 7:00 PM · 45 min')
  })

  it('is unchanged when the zones match or the student zone is missing or invalid', () => {
    const slot = { dayOfWeek: 3, startMinute: 18 * 60, durationMinutes: 25 }
    const expected = 'Every Wednesday · 6:00 PM · 25 min'
    expect(formatRecurringRuleLine(slot, { studentTimeZone: 'Europe/Paris', deviceTimeZone: 'Europe/Paris', now })).toBe(expected)
    expect(formatRecurringRuleLine(slot, { studentTimeZone: null, deviceTimeZone: 'Europe/Paris', now })).toBe(expected)
    expect(formatRecurringRuleLine(slot, { studentTimeZone: 'Not/AZone', deviceTimeZone: 'Europe/Paris', now })).toBe(expected)
  })

  it('applies the zones through groupUpcomingClasses', () => {
    const fri = { id: 'slot-fri', dayOfWeek: 5, startMinute: 20 * 60 + 30, durationMinutes: 60 }
    const view = groupUpcomingClasses(weekly('slot-fri', 'f', 2), [fri], zones)
    expect(view.recurring[0].ruleLine).toBe('Every Friday · 1:30 PM · 60 min')
  })
})

describe('group upcoming classes', () => {
  it('shows every booked class and treats a blank sourceSlotId as booked', () => {
    const sessions = [cls('b3', 9), cls('b1', 2), cls('b2', 5, { sourceSlotId: '  ' })]
    const view = groupUpcomingClasses(sessions, [])
    expect(view.booked.map((s) => s.id)).toEqual(['b1', 'b2', 'b3'])
    expect(view.recurring).toEqual([])
  })

  it('starts each recurring schedule at only its next occurrence', () => {
    const view = groupUpcomingClasses(weekly(WED.id, 'w', 12), [WED])
    expect(view.booked).toEqual([])
    expect(view.recurring).toHaveLength(1)
    expect(view.recurring[0].shown.map((s) => s.id)).toEqual(['w1'])
    expect(view.recurring[0].hiddenCount).toBe(11)
    expect(view.recurring[0].ruleLine).toBe('Every Wednesday · 6:00 PM · 25 min')
  })

  it('has no hidden count when the schedule has a single class', () => {
    const group = groupUpcomingClasses(weekly(WED.id, 'w', 1), [WED]).recurring[0]
    expect(group.shown).toHaveLength(1)
    expect(group.hiddenCount).toBe(0)
  })

  it('reveals exactly one more class each time the visible count is advanced', () => {
    const sessions = weekly(WED.id, 'w', 5)
    let visible: Record<string, number> = {}
    const seen: string[][] = []
    for (let click = 0; click < 6; click += 1) {
      const group = groupUpcomingClasses(sessions, [WED], { visibleBySlot: visible }).recurring[0]
      seen.push(group.shown.map((s) => s.id))
      visible = { ...visible, [WED.id]: group.nextVisibleCount }
    }
    expect(seen.map((ids) => ids.length)).toEqual([1, 2, 3, 4, 5, 5])
    expect(seen[4]).toEqual(['w1', 'w2', 'w3', 'w4', 'w5'])
    expect(groupUpcomingClasses(sessions, [WED], { visibleBySlot: visible }).recurring[0].hiddenCount).toBe(0)
  })

  it('reveals each schedule independently and keeps booked classes uncapped', () => {
    const sessions = [
      ...weekly(WED.id, 'w', 6, 1),
      ...weekly(FRI.id, 'f', 5, 3),
      ...Array.from({ length: 5 }, (_, i) => cls(`b${i}`, 2 + i)),
    ]
    const view = groupUpcomingClasses(sessions, [WED, FRI], { visibleBySlot: { [WED.id]: 3 } })
    expect(view.booked).toHaveLength(5)
    expect(view.recurring.map((g) => [g.slotId, g.shown.length, g.hiddenCount])).toEqual([
      ['slot-wed', 3, 3],
      ['slot-fri', 1, 4],
    ])
  })

  it('never hides a live or prepared class, and still reveals exactly one more', () => {
    const sessions = weekly(WED.id, 'w', 8)
    sessions[6] = { ...sessions[6], status: 'prepared' }
    sessions[7] = { ...sessions[7], status: 'in_progress' }
    const first = groupUpcomingClasses(sessions, [WED]).recurring[0]
    expect(first.shown.map((s) => s.id)).toEqual(['w1', 'w7', 'w8'])
    expect(first.hiddenCount).toBe(5)
    expect(first.nextVisibleCount).toBe(2)
    const second = groupUpcomingClasses(sessions, [WED], { visibleBySlot: { [WED.id]: first.nextVisibleCount } })
      .recurring[0]
    expect(second.shown.map((s) => s.id)).toEqual(['w1', 'w2', 'w7', 'w8'])
    expect(second.hiddenCount).toBe(4)
  })

  it('treats a missing or invalid visible count as the default of one', () => {
    const sessions = weekly(WED.id, 'w', 4)
    expect(groupUpcomingClasses(sessions, [WED], { visibleBySlot: { [WED.id]: Number.NaN } }).recurring[0].shown).toHaveLength(1)
    expect(groupUpcomingClasses(sessions, [WED], { visibleBySlot: { [WED.id]: 0 } }).recurring[0].shown).toHaveLength(1)
    expect(groupUpcomingClasses(sessions, [WED], { visibleBySlot: { other: 4 } }).recurring[0].shown).toHaveLength(1)
  })

  it('keeps the visible count when the first class leaves, so the next ones show', () => {
    const sessions = weekly(WED.id, 'w', 6)
    const after = sessions.slice(1)
    const group = groupUpcomingClasses(after, [WED], { visibleBySlot: { [WED.id]: 3 } }).recurring[0]
    expect(group.shown.map((s) => s.id)).toEqual(['w2', 'w3', 'w4'])
  })

  it('falls back to no rule line when the schedule no longer exists, and still reveals', () => {
    const group = groupUpcomingClasses(weekly('gone', 'w', 5), [WED]).recurring[0]
    expect(group.ruleLine).toBeNull()
    expect(group.shown).toHaveLength(1)
    expect(group.hiddenCount).toBe(4)
    expect(group.nextVisibleCount).toBe(2)
  })

  it('keeps a rescheduled occurrence in its schedule, ordered by its own date', () => {
    const sessions = [...weekly(WED.id, 'w', 4), { ...cls('moved', 2, { sourceSlotId: WED.id }) }]
    const group = groupUpcomingClasses(sessions, [WED], { visibleBySlot: { [WED.id]: 3 } }).recurring[0]
    expect(group.shown.map((s) => s.id)).toEqual(['w1', 'moved', 'w2'])
    expect(group.ruleLine).toBe('Every Wednesday · 6:00 PM · 25 min')
  })

  it('orders schedule groups by their first shown class', () => {
    const view = groupUpcomingClasses([...weekly(WED.id, 'w', 2, 10), ...weekly(FRI.id, 'f', 2, 3)], [WED, FRI])
    expect(view.recurring.map((g) => g.slotId)).toEqual(['slot-fri', 'slot-wed'])
  })

  it('only reads: input order and records are unchanged and nothing is dropped', () => {
    const sessions = [cls('late', 20, { sourceSlotId: WED.id }), cls('early', 1, { sourceSlotId: WED.id }), cls('one', 5)]
    const before = JSON.stringify(sessions)
    const view = groupUpcomingClasses(sessions, [WED])
    expect(JSON.stringify(sessions)).toBe(before)
    const total = view.booked.length + view.recurring.reduce((n, g) => n + g.shown.length + g.hiddenCount, 0)
    expect(total).toBe(sessions.length)
    expect(view.booked[0]).toBe(sessions[2])
  })

  it('does not report any balance', () => {
    const group = groupUpcomingClasses(weekly(WED.id, 'w', 5), [WED]).recurring[0]
    expect(Object.keys(group).sort()).toEqual(['hiddenCount', 'nextVisibleCount', 'ruleLine', 'shown', 'slotId'])
  })

  it('keeps two records that share an id, dropping and merging neither', () => {
    const twin = { ...cls('dup', 3, { sourceSlotId: WED.id }), scheduledFor: new Date(Date.UTC(2026, 11, 3, 10, 30)).toISOString() }
    const sessions = [cls('dup', 3, { sourceSlotId: WED.id }), twin, cls('solo', 6)]
    const view = groupUpcomingClasses(sessions, [WED], { visibleBySlot: { [WED.id]: 5 } })
    expect(view.recurring[0].shown).toHaveLength(2)
    expect(view.recurring[0].shown.map((s) => s.scheduledFor)).toEqual([sessions[0].scheduledFor, twin.scheduledFor])
    expect(view.booked).toHaveLength(1)
  })

  it('reveals one more per click even when a later class is pinned', () => {
    const sessions = weekly(WED.id, 'w', 4).map((s, i) => (i === 3 ? { ...s, status: 'prepared' } : s))
    let visible: Record<string, number> = {}
    const seen: string[][] = []
    for (let click = 0; click < 4; click += 1) {
      const group = groupUpcomingClasses(sessions, [WED], { visibleBySlot: visible }).recurring[0]
      seen.push(group.shown.map((s) => s.id))
      visible = { ...visible, [WED.id]: group.nextVisibleCount }
    }
    expect(seen).toEqual([['w1', 'w4'], ['w1', 'w2', 'w4'], ['w1', 'w2', 'w3', 'w4'], ['w1', 'w2', 'w3', 'w4']])
  })
})

describe('class row key', () => {
  it('differs for records that share an id but start at different times', () => {
    const a = { id: 'class-x', scheduledFor: '2026-10-23T12:30:00.000Z' }
    const b = { id: 'class-x', scheduledFor: '2026-10-23T13:00:00.000Z' }
    expect(classRowKey(a)).not.toBe(classRowKey(b))
    expect(classRowKey(a)).toBe(classRowKey({ ...a }))
  })
})