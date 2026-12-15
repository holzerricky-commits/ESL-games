import {
  CURATED_STUDENT_TIME_ZONES,
  DEFAULT_STUDENT_TIME_ZONE,
  isValidIanaTimeZone,
} from '@/lib/schedule/zoned-time'

const STORAGE_KEY = 'esl_schedule_rail_time_zone'

/** Default secondary rail zone — China. */
export const DEFAULT_SCHEDULE_RAIL_TIME_ZONE = DEFAULT_STUDENT_TIME_ZONE

export function readScheduleRailTimeZone(): string {
  if (typeof window === 'undefined') return DEFAULT_SCHEDULE_RAIL_TIME_ZONE
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)?.trim() ?? ''
    if (raw && isValidIanaTimeZone(raw)) return raw
    // Migrate old on/off China toggle: "1" → China, anything else → default China
    const legacy = window.localStorage.getItem('esl_schedule_show_china_time')
    if (legacy === '0') {
      // Was off — still default to China now that the control is a zone picker
      return DEFAULT_SCHEDULE_RAIL_TIME_ZONE
    }
    return DEFAULT_SCHEDULE_RAIL_TIME_ZONE
  } catch {
    return DEFAULT_SCHEDULE_RAIL_TIME_ZONE
  }
}

export function writeScheduleRailTimeZone(timeZone: string): void {
  if (typeof window === 'undefined') return
  const next =
    timeZone.trim() && isValidIanaTimeZone(timeZone.trim())
      ? timeZone.trim()
      : DEFAULT_SCHEDULE_RAIL_TIME_ZONE
  try {
    window.localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // ignore quota / private mode
  }
}

export function scheduleRailTimeZoneOptions(): ReadonlyArray<{ value: string; label: string }> {
  return CURATED_STUDENT_TIME_ZONES
}
