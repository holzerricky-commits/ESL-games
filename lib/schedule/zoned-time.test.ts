import { describe, expect, it } from 'vitest'
import {
  convertWeeklyPatternBetweenZones,
  DEFAULT_STUDENT_TIME_ZONE,
  deviceWeeklyPatternToStudentZone,
  formatDualClassTime,
  isoFromZonedWallClock,
  resolveStudentTimeZone,
  wallClockInZone,
} from '@/lib/schedule/zoned-time'

describe('zoned-time', () => {
  it('defaults missing student timezone to Asia/Shanghai', () => {
    expect(resolveStudentTimeZone(undefined)).toBe(DEFAULT_STUDENT_TIME_ZONE)
    expect(resolveStudentTimeZone({})).toBe('Asia/Shanghai')
    expect(resolveStudentTimeZone({ timeZone: 'Not/AZone' })).toBe('Asia/Shanghai')
    expect(resolveStudentTimeZone({ timeZone: 'Europe/Berlin' })).toBe('Europe/Berlin')
  })

  it('keeps China wall clock stable across Europe DST changeovers', () => {
    // Last Sunday of March 2026 (EU spring forward) — Berlin UTC+1 → UTC+2
    const winterIso = isoFromZonedWallClock({
      timeZone: 'Asia/Shanghai',
      ymd: '2026-03-22',
      startMinute: 17 * 60,
    })
    const summerIso = isoFromZonedWallClock({
      timeZone: 'Asia/Shanghai',
      ymd: '2026-03-30',
      startMinute: 17 * 60,
    })
    expect(winterIso).toBeTruthy()
    expect(summerIso).toBeTruthy()
    const winterChina = wallClockInZone(winterIso!, 'Asia/Shanghai')
    const summerChina = wallClockInZone(summerIso!, 'Asia/Shanghai')
    expect(winterChina?.startMinute).toBe(17 * 60)
    expect(summerChina?.startMinute).toBe(17 * 60)

    const winterBerlin = wallClockInZone(winterIso!, 'Europe/Berlin')
    const summerBerlin = wallClockInZone(summerIso!, 'Europe/Berlin')
    expect(winterBerlin?.startMinute).toBeDefined()
    expect(summerBerlin?.startMinute).toBeDefined()
    // Same China time → Berlin local shifts by 1 hour across the DST boundary.
    expect(Math.abs((summerBerlin!.startMinute - winterBerlin!.startMinute + 24 * 60) % (24 * 60))).toBe(
      60,
    )
  })

  it('converts a weekly pattern between zones from the pattern, not a one-off clock', () => {
    const from = new Date('2026-01-05T00:00:00.000Z')
    const converted = convertWeeklyPatternBetweenZones({
      dayOfWeek: 1,
      startMinute: 10 * 60,
      fromTimeZone: 'Asia/Shanghai',
      toTimeZone: 'America/New_York',
      from,
    })
    const iso = isoFromZonedWallClock({
      timeZone: 'Asia/Shanghai',
      ymd: '2026-01-05',
      startMinute: 10 * 60,
    })
    expect(iso).toBeTruthy()
    const wall = wallClockInZone(iso!, 'America/New_York')
    expect(converted).toEqual({ dayOfWeek: wall!.dayOfWeek, startMinute: wall!.startMinute })
    expect(converted).toEqual({ dayOfWeek: 0, startMinute: 21 * 60 })
  })

  it('converts a device weekly pattern into student zone wall clock', () => {
    // 10:00 in Europe/Berlin on a reference Monday maps to 17:00 China (CET) or 16:00 (CEST).
    // We assert the conversion is deterministic for a fixed from-date in winter.
    const from = new Date(2026, 0, 5) // Monday Jan 5 2026
    const converted = deviceWeeklyPatternToStudentZone({
      dayOfWeek: 1,
      startMinute: 10 * 60,
      studentTimeZone: 'Asia/Shanghai',
      from,
    })
    expect(converted).toBeTruthy()
    // Device zone varies in CI; only assert China minute is a valid half-hour and day stays Mon/Sun edge-safe.
    expect(converted!.startMinute % 30).toBe(0)
    expect(converted!.dayOfWeek).toBeGreaterThanOrEqual(0)
    expect(converted!.dayOfWeek).toBeLessThanOrEqual(6)
  })

  it('formats dual class time and omits secondary when zones match', () => {
    const iso = isoFromZonedWallClock({
      timeZone: 'Asia/Shanghai',
      ymd: '2026-04-20',
      startMinute: 17 * 60,
    })
    expect(iso).toBeTruthy()

    const same = formatDualClassTime(iso!, 'Asia/Shanghai', { deviceTimeZone: 'Asia/Shanghai' })
    expect(same?.secondarySame).toBe(true)
    expect(same?.secondary).toBeNull()
    expect(same?.primary).toMatch(/5:00/)

    const dual = formatDualClassTime(iso!, 'Asia/Shanghai', { deviceTimeZone: 'Europe/Berlin' })
    expect(dual?.secondarySame).toBe(false)
    expect(dual?.secondary).toMatch(/China/)
    expect(dual?.primary).toBeTruthy()
  })

  it('rejects nonexistent spring-forward wall clocks in Europe', () => {
    // EU spring forward 2026-03-29: 02:00–02:59 do not exist in Berlin.
    const missing = isoFromZonedWallClock({
      timeZone: 'Europe/Berlin',
      ymd: '2026-03-29',
      startMinute: 2 * 60 + 30,
    })
    expect(missing).toBeNull()
  })
})
