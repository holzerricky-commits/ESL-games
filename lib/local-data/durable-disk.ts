/**
 * Explicit disk capability for teacher JSON under data/students.
 *
 * A writable filesystem right now is not durable storage. This does not probe
 * the disk and does not read NODE_ENV. `npm run start` on the teacher's PC
 * still has NODE_ENV=production and must keep disk storage.
 *
 * - No ESL_DURABLE_DISK, and not Vercel: enabled (this PC).
 * - VERCEL=1: disabled. Hosted instances do not keep data/students.
 * - ESL_DURABLE_DISK=on|true|1|yes: enabled, including a future hosted backend.
 * - ESL_DURABLE_DISK=off|false|0|no: disabled, including on this PC.
 */

import { DURABLE_DISK_DISABLED_ERROR } from '@/lib/local-data/durable-disk-response'

export { DURABLE_DISK_DISABLED_ERROR }

const ENABLED = new Set(['1', 'true', 'on', 'yes'])
const DISABLED = new Set(['0', 'false', 'off', 'no'])

export function isDurableDiskEnabled(env: Record<string, string | undefined> = process.env): boolean {
  const explicit = env.ESL_DURABLE_DISK?.trim().toLowerCase()
  if (explicit && ENABLED.has(explicit)) return true
  if (explicit && DISABLED.has(explicit)) return false
  if (env.VERCEL === '1') return false
  return true
}
