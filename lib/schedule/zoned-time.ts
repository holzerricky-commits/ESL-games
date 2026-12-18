import { formatInTimeZone, fromZonedTime, toZonedTime } from 'date-fns-tz'

/** Default student zone — China observes a single permanent offset (no DST). */
export const DEFAULT_STUDENT_TIME_ZONE = 'Asia/Shanghai'

export const CURATED_STUDENT_TIME_ZONES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'Asia/Shanghai', label: 'China (Shanghai)' },
  { value: 'Asia/Hong_Kong', label: 'Hong Kong' },
  { value: 'Asia/Taipei', label: 'Taiwan (Taipei)' },
  { value: 'Asia/Singapore', label: 'Singapore' },
  { value: 'Europe/Berlin', label: 'Central Europe (Berlin)' },
  { value: 'Europe/London', label: 'UK (London)' },
  { value: 'Europe/Paris', label: 'France (Paris)' },
  { value: 'Europe/Amsterdam', label: 'Netherlands (Amsterdam)' },
  { value: 'America/New_York', label: 'US Eastern' },
  { value: 'UTC', label: 'UTC' },
]

const SHORT_ZONE_LABELS: Record<string, string> = {
  'Asia/Shanghai': 'China',
  'Asia/Hong_Kong': 'Hong Kong',
  'Asia/Taipei': 'Taiwan',
  'Asia/Singapore': 'Singapore',
  'Europe/Berlin': 'Berlin',
  'Europe/London': 'London',
  'Europe/Paris': 'Paris',
  'Europe/Amsterdam': 'Amsterdam',
  'America/New_York': 'US Eastern',
  UTC: 'UTC',
}

export function getDeviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export function isValidIanaTimeZone(timeZone: string): boolean {
  const tz = timeZone.trim()
  if (!tz) return false
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date())
    return true
  } catch {
    return false
  }
}

export function resolveStudentTimeZone(
  student: { timeZone?: string | null } | null | undefined,
): string {
  const raw = typeof student?.timeZone === 'string' ? student.timeZone.trim() : ''
  if (raw && isValidIanaTimeZone(raw)) return raw
  return DEFAULT_STUDENT_TIME_ZONE
}

export function shortTimeZoneLabel(timeZone: string): string {
  if (SHORT_ZONE_LABELS[timeZone]) return SHORT_ZONE_LABELS[timeZone]
  const curated = CURATED_STUDENT_TIME_ZONES.find((row) => row.value === timeZone)
  if (curated) return curated.label
  const city = timeZone.includes('/') ? timeZone.slice(timeZone.lastIndexOf('/') + 1) : timeZone
  return city.replace(/_/g, ' ')
}

export function localDateKeyFromParts(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${year}-${m}-${d}`
}

export function parseDateKey(ymd: string): { year: number; monthIndex: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null
  const year = Number(ymd.slice(0, 4))
  const monthIndex = Number(ymd.slice(5, 7)) - 1
  const day = Number(ymd.slice(8, 10))
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || !Number.isInteger(day)) return null
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null
  return { year, monthIndex, day }
}

export type ZonedWallClock = {
  dateKey: string
  dayOfWeek: number
  startMinute: number
}

/** Wall-clock fields of an absolute instant in a named zone. */
export function wallClockInZone(isoOrDate: string | Date, timeZone: string): ZonedWallClock | null {
  const instant = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (!Number.isFinite(instant.getTime())) return null
  const tz = isValidIanaTimeZone(timeZone) ? timeZone : DEFAULT_STUDENT_TIME_ZONE
  const zoned = toZonedTime(instant, tz)
  return {
    dateKey: formatInTimeZone(instant, tz, 'yyyy-MM-dd'),
    dayOfWeek: zoned.getDay(),
    startMinute: zoned.getHours() * 60 + zoned.getMinutes(),
  }
}

/**
 * Build a UTC ISO string from a civil date + minute-of-day in `timeZone`.
 * Returns null when the wall clock does not exist (DST spring-forward gap).
 */
export function isoFromZonedWallClock(input: {
  timeZone: string
  ymd: string
  startMinute: number
}): string | null {
  const parts = parseDateKey(input.ymd)
  if (!parts) return null
  const startMinute = Math.floor(Number(input.startMinute))
  if (!Number.isFinite(startMinute) || startMinute < 0 || startMinute >= 24 * 60) return null
  const tz = isValidIanaTimeZone(input.timeZone) ? input.timeZone : DEFAULT_STUDENT_TIME_ZONE
  const hours = Math.floor(startMinute / 60)
  const minutes = startMinute % 60
  const wall = new Date(parts.year, parts.monthIndex, parts.day, hours, minutes, 0, 0)
  const utc = fromZonedTime(wall, tz)
  if (!Number.isFinite(utc.getTime())) return null
  const roundTrip = wallClockInZone(utc, tz)
  if (!roundTrip || roundTrip.dateKey !== input.ymd || roundTrip.startMinute !== startMinute) {
    return null
  }
  return utc.toISOString()
}

/** Device-local civil date + startMinute → UTC ISO (teacher calendar pick). */
export function isoFromDeviceWallClock(date: Date, startMinute: number): string {
  const out = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)
  out.setMinutes(Math.floor(startMinute))
  return out.toISOString()
}

export function deviceDateKey(day: Date): string {
  return localDateKeyFromParts(day.getFullYear(), day.getMonth(), day.getDate())
}

/** Next (or same) device-local calendar date matching `dayOfWeek`. */
export function nextDeviceDateForDayOfWeek(dayOfWeek: number, from: Date = new Date()): Date {
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12, 0, 0, 0)
  for (let i = 0; i < 7; i += 1) {
    if (cursor.getDay() === dayOfWeek) {
      return new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate())
    }
    cursor.setDate(cursor.getDate() + 1)
  }
  return new Date(from.getFullYear(), from.getMonth(), from.getDate())
}

/**
 * Convert a teacher device-local weekly pattern into the student’s zone wall clock.
 * Uses the next matching weekday from `from` as the reference occurrence.
 */
export function deviceWeeklyPatternToStudentZone(input: {
  dayOfWeek: number
  startMinute: number
  studentTimeZone: string
  from?: Date
}): { dayOfWeek: number; startMinute: number } | null {
  const ref = nextDeviceDateForDayOfWeek(input.dayOfWeek, input.from ?? new Date())
  const iso = isoFromDeviceWallClock(ref, input.startMinute)
  const wall = wallClockInZone(iso, input.studentTimeZone)
  if (!wall) return null
  return { dayOfWeek: wall.dayOfWeek, startMinute: wall.startMinute }
}

/**
 * If this student-anchored slot produces an occurrence on the given device-local
 * calendar day, return that occurrence’s device-local start minute.
 */
export function deviceLocalStartForStudentSlotOnDate(input: {
  slotDayOfWeek: number
  slotStartMinute: number
  studentTimeZone: string
  targetDay: Date
}): number | null {
  const targetKey = deviceDateKey(input.targetDay)
  const tz = input.studentTimeZone
  const candidates: string[] = []
  for (let offset = -1; offset <= 1; offset += 1) {
    const d = new Date(
      input.targetDay.getFullYear(),
      input.targetDay.getMonth(),
      input.targetDay.getDate() + offset,
    )
    candidates.push(deviceDateKey(d))
  }
  // Also try the target key expressed via zoned noon of nearby UTC days
  for (const ymd of candidates) {
    const probeIso = isoFromZonedWallClock({
      timeZone: tz,
      ymd,
      startMinute: 12 * 60,
    })
    if (!probeIso) continue
    const probeWall = wallClockInZone(probeIso, tz)
    if (!probeWall || probeWall.dayOfWeek !== input.slotDayOfWeek) continue
    const occurrenceIso = isoFromZonedWallClock({
      timeZone: tz,
      ymd,
      startMinute: input.slotStartMinute,
    })
    if (!occurrenceIso) continue
    const when = new Date(occurrenceIso)
    if (!Number.isFinite(when.getTime())) continue
    if (deviceDateKey(when) !== targetKey) continue
    return when.getHours() * 60 + when.getMinutes()
  }
  return null
}

export function formatClockMinute(startMinute: number): string {
  const h = Math.floor(startMinute / 60)
  const m = startMinute % 60
  const suffix = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`
}

export type DualClassTime = {
  primary: string
  secondary: string | null
  secondarySame: boolean
  primaryDateKey: string
  secondaryDateKey: string
}

/**
 * Student-zone clock for a teacher device-local minute on `refDay`
 * (used by the schedule time rail when China time is shown).
 */
export function formatStudentZoneForDeviceMinute(
  deviceMinute: number,
  refDay: Date,
  studentTimeZone: string = DEFAULT_STUDENT_TIME_ZONE,
): string {
  const hours = Math.floor(deviceMinute / 60)
  const minutes = ((deviceMinute % 60) + 60) % 60
  const instant = new Date(
    refDay.getFullYear(),
    refDay.getMonth(),
    refDay.getDate(),
    hours,
    minutes,
    0,
    0,
  )
  const tz = isValidIanaTimeZone(studentTimeZone) ? studentTimeZone : DEFAULT_STUDENT_TIME_ZONE
  return formatInTimeZone(instant, tz, 'h:mm a')
}

export function formatDualClassTime(
  iso: string,
  studentTimeZone: string,
  options?: { deviceTimeZone?: string },
): DualClassTime | null {
  const instant = new Date(iso)
  if (!Number.isFinite(instant.getTime())) return null
  const deviceTz = options?.deviceTimeZone ?? getDeviceTimeZone()
  const studentTz = isValidIanaTimeZone(studentTimeZone) ? studentTimeZone : DEFAULT_STUDENT_TIME_ZONE

  const primaryWall = wallClockInZone(instant, deviceTz)
  const secondaryWall = wallClockInZone(instant, studentTz)
  if (!primaryWall || !secondaryWall) return null

  const primary = formatInTimeZone(instant, deviceTz, 'h:mm a')
  const secondarySame = deviceTz === studentTz
  const secondary = secondarySame
    ? null
    : `${formatInTimeZone(instant, studentTz, 'h:mm a')} ${shortTimeZoneLabel(studentTz)}`

  return {
    primary,
    secondary,
    secondarySame,
    primaryDateKey: primaryWall.dateKey,
    secondaryDateKey: secondaryWall.dateKey,
  }
}

/** Preview secondary student time for a device-local pick (create/edit forms). */
export function formatStudentTimePreview(input: {
  dayOfWeek: number
  startMinute: number
  studentTimeZone: string
  from?: Date
}): string | null {
  const converted = deviceWeeklyPatternToStudentZone({
    dayOfWeek: input.dayOfWeek,
    startMinute: input.startMinute,
    studentTimeZone: input.studentTimeZone,
    from: input.from,
  })
  if (!converted) return null
  return `${formatClockMinute(converted.startMinute)} ${shortTimeZoneLabel(input.studentTimeZone)}`
}

export function zonedDateKeyToday(timeZone: string, now: Date = new Date()): string {
  const tz = isValidIanaTimeZone(timeZone) ? timeZone : DEFAULT_STUDENT_TIME_ZONE
  return formatInTimeZone(now, tz, 'yyyy-MM-dd')
}

/** Add calendar days to a YYYY-MM-DD key (civil arithmetic, not DST-aware). */
export function addDaysToDateKey(ymd: string, days: number): string | null {
  const parts = parseDateKey(ymd)
  if (!parts) return null
  const dt = new Date(Date.UTC(parts.year, parts.monthIndex, parts.day + days))
  return localDateKeyFromParts(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate())
}

export function dayOfWeekForDateKey(ymd: string, timeZone: string): number | null {
  const iso = isoFromZonedWallClock({ timeZone, ymd, startMinute: 12 * 60 })
  if (!iso) return null
  const wall = wallClockInZone(iso, timeZone)
  return wall?.dayOfWeek ?? null
}

/**
 * Re-express a weekly wall clock from one zone into another.
 * Uses the next matching weekday so the offset is the one future classes will hit.
 * A spring-forward gap skips to the following week.
 */
export function convertWeeklyPatternBetweenZones(input: {
  dayOfWeek: number
  startMinute: number
  fromTimeZone: string
  toTimeZone: string
  from?: Date
}): { dayOfWeek: number; startMinute: number } | null {
  const fromTz = isValidIanaTimeZone(input.fromTimeZone) ? input.fromTimeZone : DEFAULT_STUDENT_TIME_ZONE
  const toTz = isValidIanaTimeZone(input.toTimeZone) ? input.toTimeZone : DEFAULT_STUDENT_TIME_ZONE
  const dayOfWeek = Math.floor(input.dayOfWeek)
  const startMinute = Math.floor(input.startMinute)
  if (dayOfWeek < 0 || dayOfWeek > 6) return null
  if (!Number.isFinite(startMinute) || startMinute < 0 || startMinute >= 24 * 60) return null

  let weekStart = zonedDateKeyToday(fromTz, input.from ?? new Date())
  for (let week = 0; week < 3 && weekStart; week += 1) {
    let cursor: string | null = weekStart
    for (let i = 0; i < 7 && cursor; i += 1) {
      if (dayOfWeekForDateKey(cursor, fromTz) === dayOfWeek) {
        const iso = isoFromZonedWallClock({ timeZone: fromTz, ymd: cursor, startMinute })
        if (iso) {
          const wall = wallClockInZone(iso, toTz)
          if (wall) return { dayOfWeek: wall.dayOfWeek, startMinute: wall.startMinute }
        }
        break
      }
      cursor = addDaysToDateKey(cursor, 1)
    }
    weekStart = addDaysToDateKey(weekStart, 7)
  }
  return null
}
