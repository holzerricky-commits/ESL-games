import { describe, expect, it } from 'vitest'
import { isDurableDiskEnabled } from '@/lib/local-data/durable-disk'
import { responseConfirmsDurableDisk } from '@/lib/local-data/durable-disk-response'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'

describe('durable disk capability', () => {
  it('is on for this PC, including a production start, and off for Vercel unless configured', () => {
    expect(isDurableDiskEnabled({})).toBe(true)
    expect(isDurableDiskEnabled({ NODE_ENV: 'production' })).toBe(true)
    expect(isDurableDiskEnabled({ NODE_ENV: 'production', VERCEL: '1' })).toBe(false)
    expect(isDurableDiskEnabled({ VERCEL: '1' })).toBe(false)
    expect(isDurableDiskEnabled({ VERCEL: '1', ESL_DURABLE_DISK: 'on' })).toBe(true)
    expect(isDurableDiskEnabled({ VERCEL: '1', ESL_DURABLE_DISK: 'true' })).toBe(true)
    expect(isDurableDiskEnabled({ ESL_DURABLE_DISK: 'off' })).toBe(false)
    expect(isDurableDiskEnabled({ ESL_DURABLE_DISK: '0', NODE_ENV: 'development' })).toBe(false)
    expect(isDurableDiskEnabled({ VERCEL: '0' })).toBe(true)
  })

  it('treats HTTP success without the flag as not durable', () => {
    expect(responseConfirmsDurableDisk({ ok: true })).toBe(false)
    expect(responseConfirmsDurableDisk({ ok: true, durableDisk: false })).toBe(false)
    expect(responseConfirmsDurableDisk({ ok: true, durableDisk: true })).toBe(true)
    expect(responseConfirmsDurableDisk(null)).toBe(false)
    expect(responseConfirmsDurableDisk([{ durableDisk: true }])).toBe(false)
  })

  it('returns 503 when disabled and stamps success only while disk is enabled', async () => {
    const previousDisk = process.env.ESL_DURABLE_DISK
    const previousVercel = process.env.VERCEL
    process.env.ESL_DURABLE_DISK = 'off'
    delete process.env.VERCEL
    try {
      const blocked = durableDiskDisabledResponse()
      expect(blocked?.status).toBe(503)
      expect(await blocked!.json()).toMatchObject({ ok: false, durableDisk: false })
      expect(jsonWithDurableDisk({ ok: true }).status).toBe(503)
    } finally {
      if (previousDisk === undefined) delete process.env.ESL_DURABLE_DISK
      else process.env.ESL_DURABLE_DISK = previousDisk
      if (previousVercel === undefined) delete process.env.VERCEL
      else process.env.VERCEL = previousVercel
    }

    delete process.env.ESL_DURABLE_DISK
    delete process.env.VERCEL
    try {
      const enabled = jsonWithDurableDisk({ ok: true, progress: {} })
      expect(enabled.status).toBe(200)
      expect(await enabled.json()).toMatchObject({ ok: true, durableDisk: true, progress: {} })
    } finally {
      if (previousDisk === undefined) delete process.env.ESL_DURABLE_DISK
      else process.env.ESL_DURABLE_DISK = previousDisk
      if (previousVercel === undefined) delete process.env.VERCEL
      else process.env.VERCEL = previousVercel
    }
  })
})
