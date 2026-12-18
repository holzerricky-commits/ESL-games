/** On-disk weekly teaching schedule (config + slot assignments + per-date exceptions). */
export type WeeklyScheduleDiskPayload = {
  config: Record<string, unknown> | null
  assignments: unknown[]
  exceptions: unknown[]
}

export function emptyWeeklyScheduleDiskPayload(): WeeklyScheduleDiskPayload {
  return { config: null, assignments: [], exceptions: [] }
}

export function normalizeWeeklyScheduleDiskPayload(raw: unknown): WeeklyScheduleDiskPayload {
  const empty = emptyWeeklyScheduleDiskPayload()
  if (!raw || typeof raw !== 'object') return empty
  const o = raw as Record<string, unknown>
  const config =
    o.config && typeof o.config === 'object' && !Array.isArray(o.config)
      ? (o.config as Record<string, unknown>)
      : null
  const assignments = Array.isArray(o.assignments) ? o.assignments : []
  const exceptions = Array.isArray(o.exceptions) ? o.exceptions : []
  return { config, assignments, exceptions }
}

/**
 * Apply a PUT body onto the current disk schedule.
 * Omitted `exceptions` keep existing cancelled dates so a partial write cannot
 * resurrect classes the teacher already cancelled.
 */
export function mergeWeeklySchedulePutBody(
  incoming: unknown,
  current: WeeklyScheduleDiskPayload,
): WeeklyScheduleDiskPayload {
  if (!incoming || typeof incoming !== 'object') return current
  const o = incoming as Record<string, unknown>
  return normalizeWeeklyScheduleDiskPayload({
    ...o,
    exceptions: Array.isArray(o.exceptions) ? o.exceptions : current.exceptions,
  })
}

export function isWeeklyScheduleDiskPayloadEmpty(payload: WeeklyScheduleDiskPayload): boolean {
  return payload.config == null && payload.assignments.length === 0 && payload.exceptions.length === 0
}

function rowRecord(row: unknown): Record<string, unknown> | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null
  return row as Record<string, unknown>
}

function rowId(row: unknown): string | null {
  const record = rowRecord(row)
  if (!record || typeof record.id !== 'string') return null
  const id = record.id.trim()
  return id || null
}

function rowUpdatedAtMs(row: unknown): number {
  const record = rowRecord(row)
  if (!record || typeof record.updatedAt !== 'string') return 0
  const ms = Date.parse(record.updatedAt)
  return Number.isFinite(ms) ? ms : 0
}

/**
 * Union disk + browser rows. Same id keeps the newer updatedAt.
 * A browser-only row is kept only when it was written around this page load
 * (updatedAt >= adoptBrowserOnlyAfterMs). Older browser copies are leftovers
 * from before disk became the source of truth, including slots already deleted.
 */
function mergeRowsById(
  diskRows: unknown[],
  browserRows: unknown[],
  adoptBrowserOnlyAfterMs: number,
): { rows: unknown[]; changed: boolean } {
  const byId = new Map<string, unknown>()
  for (const row of diskRows) {
    const id = rowId(row)
    if (!id || byId.has(id)) continue
    byId.set(id, row)
  }
  let changed = false
  for (const row of browserRows) {
    const id = rowId(row)
    if (!id) continue
    const existing = byId.get(id)
    if (!existing) {
      if (rowUpdatedAtMs(row) >= adoptBrowserOnlyAfterMs) {
        byId.set(id, row)
        changed = true
      }
      continue
    }
    if (rowUpdatedAtMs(row) > rowUpdatedAtMs(existing)) {
      byId.set(id, row)
      changed = true
    }
  }
  const rows: unknown[] = []
  const seen = new Set<string>()
  for (const row of diskRows) {
    const id = rowId(row)
    if (!id || seen.has(id)) continue
    seen.add(id)
    rows.push(byId.get(id) ?? row)
  }
  for (const row of browserRows) {
    const id = rowId(row)
    if (!id || seen.has(id)) continue
    const adopted = byId.get(id)
    if (!adopted) continue
    seen.add(id)
    rows.push(adopted)
  }
  return { rows, changed }
}

export function mergeWeeklyScheduleDiskPayload(
  disk: WeeklyScheduleDiskPayload,
  browser: WeeklyScheduleDiskPayload,
  adoptBrowserOnlyAfterMs: number,
): { payload: WeeklyScheduleDiskPayload; changed: boolean } {
  const assignments = mergeRowsById(disk.assignments, browser.assignments, adoptBrowserOnlyAfterMs)
  const exceptions = mergeRowsById(disk.exceptions, browser.exceptions, adoptBrowserOnlyAfterMs)
  let config = disk.config
  let configChanged = false
  if (!disk.config && browser.config) {
    config = browser.config
    configChanged = true
  }
  return {
    payload: {
      config,
      assignments: assignments.rows,
      exceptions: exceptions.rows,
    },
    changed: assignments.changed || exceptions.changed || configChanged,
  }
}
