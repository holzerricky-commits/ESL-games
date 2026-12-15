import { describe, expect, it } from 'vitest'
import { isBusySaveMessage, SAVE_BUSY_MESSAGE } from '@/lib/local-data/save-busy'

describe('isBusySaveMessage', () => {
  it('treats a dropped request and a Windows file lock as retryable', () => {
    expect(isBusySaveMessage('Failed to fetch')).toBe(true)
    expect(isBusySaveMessage('NetworkError when attempting to fetch resource.')).toBe(true)
    expect(isBusySaveMessage("EPERM: operation not permitted, rename 'a.tmp' -> 'a.json'")).toBe(true)
    expect(isBusySaveMessage(SAVE_BUSY_MESSAGE)).toBe(true)
  })

  it('leaves real save errors alone', () => {
    expect(isBusySaveMessage('Invalid JSON body.')).toBe(false)
    expect(isBusySaveMessage('Save failed (400)')).toBe(false)
  })
})
