/**
 * Presentation grouping for the CLASSES tab "Upcoming lessons".
 *
 * Read-only: it never changes, drops or re-saves a class record. Hidden recurring
 * classes stay in storage and stay on the calendar. Nothing here is a balance;
 * prepaid packages (later) must be their own records, not derived from this.
 */
import { fmtScheduleMinute } from '@/lib/schedule/schedule-time-labels'
import {
  addDaysToDateKey,
  dayOfWeekForDateKey,
  getDeviceTimeZone,
  isoFromZonedWallClock,
  isValidIanaTimeZone,
  wallClockInZone,
  zonedDateKeyToday,
} from '@/lib/schedule/zoned-time'

/** Each recurring schedule starts with only its next occurrence visible. */
export const DEFAULT_VISIBLE_PER_SCHEDULE = 1

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

type GroupableSession = { id: string; scheduledFor: string; status: string; sourceSlotId?: string | null }
type GroupableSlot = { id: string; dayOfWeek: number; startMinute: number; durationMinutes: number }

export type RecurringClassGroup<S extends GroupableSession> = {
  slotId: string
  /** "Every Wednesday · 6:00 PM · 25 min", or null when the schedule no longer exists. */
  ruleLine: string | null
  shown: S[]
  hiddenCount: number
  /** Visible count that reveals exactly one more class. Unchanged when nothing is hidden. */
  nextVisibleCount: number
}

export type UpcomingClassesView<S extends GroupableSession> = {
  booked: S[]
  recurring: RecurringClassGroup<S>[]
}

export type RuleLineZones = {
  /** Zone the weekly slot is stored in. When set, the line is shown in the teacher's device zone. */
  studentTimeZone?: string | null
  deviceTimeZone?: string
  now?: Date
}

/**
 * Slots store their weekday and time in the student's zone, but class cards show times in the
 * teacher's device zone. Convert so the rule line and the cards read the same.
 */
function slotInDeviceZone(
  slot: Pick<GroupableSlot, 'dayOfWeek' | 'startMinute'>,
  zones: RuleLineZones,
): { dayOfWeek: number; startMinute: number } {
  const studentTz = zones.studentTimeZone?.trim()
  const deviceTz = zones.deviceTimeZone ?? getDeviceTimeZone()
  if (!studentTz || !isValidIanaTimeZone(studentTz) || studentTz === deviceTz) return slot
  let ymd: string | null = zonedDateKeyToday(studentTz, zones.now ?? new Date())
  for (let i = 0; i < 8 && ymd; i += 1) {
    if (dayOfWeekForDateKey(ymd, studentTz) === slot.dayOfWeek) {
      const iso = isoFromZonedWallClock({ timeZone: studentTz, ymd, startMinute: slot.startMinute })
      const wall = iso ? wallClockInZone(iso, deviceTz) : null
      return wall ? { dayOfWeek: wall.dayOfWeek, startMinute: wall.startMinute } : slot
    }
    ymd = addDaysToDateKey(ymd, 1)
  }
  return slot
}

/** "Every Wednesday · 6:00 PM · 25 min". Separate from the shorter payment-sheet line. */
export function formatRecurringRuleLine(
  slot: Pick<GroupableSlot, 'dayOfWeek' | 'startMinute' | 'durationMinutes'>,
  zones: RuleLineZones = {},
): string {
  const shown = slotInDeviceZone(slot, zones)
  const day = WEEKDAY_NAMES[shown.dayOfWeek] ?? 'week'
  return `Every ${day} · ${fmtScheduleMinute(shown.startMinute)} · ${slot.durationMinutes} min`
}

/**
 * React key for a class row. Class ids come from the slot and the local date, so two records can
 * share an id (a slot time that moved between two generations). Adding the start time keeps
 * both rows rendered. Presentation only: no record is changed.
 */
export function classRowKey(session: { id: string; scheduledFor: string }): string {
  return `${session.id}@${session.scheduledFor}`
}

function startMs(session: GroupableSession): number {
  const ms = new Date(session.scheduledFor).getTime()
  return Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER
}

function byDate(a: GroupableSession, b: GroupableSession): number {
  return startMs(a) - startMs(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/** A live or already-prepared class must never be hidden by the limit. */
function isPinned(session: GroupableSession): boolean {
  return session.status === 'in_progress' || session.status === 'prepared'
}

/**
 * Splits upcoming classes into hand-booked ones (all shown) and one group per
 * recurring schedule (`sourceSlotId`): the next occurrence shown, more revealed one at a time.
 */
export function groupUpcomingClasses<S extends GroupableSession>(
  sessions: ReadonlyArray<S>,
  slots: ReadonlyArray<GroupableSlot>,
  options: {
    /** How many occurrences of each schedule are visible. Missing schedules show the default (1). */
    visibleBySlot?: Readonly<Record<string, number>>
  } & RuleLineZones = {},
): UpcomingClassesView<S> {
  const slotsById = new Map(slots.map((slot) => [slot.id, slot]))
  const booked: S[] = []
  const bySlot = new Map<string, S[]>()

  for (const session of [...sessions].sort(byDate)) {
    const slotId = session.sourceSlotId?.trim()
    if (!slotId) {
      booked.push(session)
      continue
    }
    const group = bySlot.get(slotId)
    if (group) group.push(session)
    else bySlot.set(slotId, [session])
  }

  const recurring: RecurringClassGroup<S>[] = []
  for (const [slotId, group] of bySlot) {
    const requested = options.visibleBySlot?.[slotId]
    const limit = Math.max(1, Math.floor(Number.isFinite(requested) ? (requested as number) : DEFAULT_VISIBLE_PER_SCHEDULE))
    const isShown = (session: S, index: number) => index < limit || isPinned(session)
    const shown = group.filter(isShown)
    const firstHiddenIndex = group.findIndex((session, index) => !isShown(session, index))
    const slot = slotsById.get(slotId)
    recurring.push({
      slotId,
      ruleLine: slot ? formatRecurringRuleLine(slot, options) : null,
      shown,
      hiddenCount: group.length - shown.length,
      // Setting the visible count to this reveals exactly one more class, in date order.
      nextVisibleCount: firstHiddenIndex < 0 ? limit : firstHiddenIndex + 1,
    })
  }
  recurring.sort((a, b) => byDate(a.shown[0], b.shown[0]))

  return { booked, recurring }
}
