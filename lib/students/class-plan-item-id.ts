/** Stable id for new class plan items (create / first persist only — never on legacy read). */
export function createClassPlanItemId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `plan-${crypto.randomUUID()}`
  }
  return `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
