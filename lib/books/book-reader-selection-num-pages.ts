/**
 * Page count to install when the open unit changes.
 * A cached count for that unit is restored. Unknown counts are null so the
 * reader does not keep the previous file's length and clamp the landing page.
 */
export function nextNumPagesAfterSelectionChange(
  nextUnitId: string | null,
  getCachedNumPages?: (unitId: string) => number | null | undefined,
): number | null {
  const uid = nextUnitId?.trim() ?? ''
  if (!uid || !getCachedNumPages) return null
  const cached = getCachedNumPages(uid)
  if (cached == null || !Number.isFinite(cached) || cached < 1) return null
  return Math.floor(cached)
}
