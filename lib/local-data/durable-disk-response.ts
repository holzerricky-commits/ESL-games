/**
 * Shared proof that a local-data response came from storage configured as durable.
 * HTTP success is not that proof. Safe to import from client components.
 */

export const DURABLE_DISK_DISABLED_ERROR = 'Durable disk storage is not configured.'

export function responseConfirmsDurableDisk(body: unknown): boolean {
  return Boolean(body) && typeof body === 'object' && !Array.isArray(body) && (body as { durableDisk?: unknown }).durableDisk === true
}

/** Body of a successful response that explicitly confirms durable disk. Null otherwise. */
export async function readDurableDiskJson(res: Response): Promise<Record<string, unknown> | null> {
  if (!res.ok) return null
  const body = await res.json().catch(() => null)
  if (!responseConfirmsDurableDisk(body)) return null
  return body as Record<string, unknown>
}

/** Throws unless the write response is HTTP success and confirms durable disk. */
export async function assertDurableDiskWrite(res: Response): Promise<void> {
  const body = await res.json().catch(() => null)
  if (res.ok && responseConfirmsDurableDisk(body)) return
  const message =
    body &&
    typeof body === 'object' &&
    !Array.isArray(body) &&
    typeof (body as { error?: unknown }).error === 'string'
      ? (body as { error: string }).error
      : res.ok
        ? DURABLE_DISK_DISABLED_ERROR
        : `Save failed (${res.status})`
  throw new Error(message)
}
