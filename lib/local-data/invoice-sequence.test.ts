import { mkdir, rm, writeFile } from 'node:fs/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const paths = vi.hoisted(() => {
  const fs = require('node:fs') as typeof import('node:fs')
  const os = require('node:os') as typeof import('node:os')
  const nodePath = require('node:path') as typeof import('node:path')
  const dir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'invoice-seq-'))
  return {
    dir,
    students: nodePath.join(dir, 'students.json'),
    sequence: nodePath.join(dir, 'invoice-sequence.json'),
    profile: nodePath.join(dir, 'teacher-payment-profile.json'),
    paymentAssets: nodePath.join(dir, 'payment-assets'),
    invoiceAssets: nodePath.join(dir, 'invoice-assets'),
  }
})

vi.mock('@/lib/local-data/student-records-paths', () => ({
  STUDENT_RECORDS_DIR: paths.dir,
  STUDENTS_JSON_PATH: paths.students,
  INVOICE_SEQUENCE_JSON_PATH: paths.sequence,
  TEACHER_PAYMENT_PROFILE_JSON_PATH: paths.profile,
  TEACHER_PAYMENT_ASSETS_DIR: paths.paymentAssets,
  INVOICE_ASSETS_DIR: paths.invoiceAssets,
}))

import {
  allocateNextInvoiceNumber,
  peekNextInvoiceNumber,
  writeInvoiceSequenceNext,
} from '@/lib/local-data/teacher-payment-disk-server'

beforeEach(async () => {
  await mkdir(paths.dir, { recursive: true })
})

afterEach(async () => {
  await rm(paths.students, { force: true })
  await rm(paths.sequence, { force: true })
})

describe('invoice sequence', () => {
  it('does not restart at 001 when invoices exist and the sequence file is missing', async () => {
    await writeFile(
      paths.students,
      JSON.stringify([
        {
          id: 'student-1',
          name: 'Ella',
          paymentInvoices: [{ number: '005' }],
        },
      ]),
      'utf8',
    )

    expect(await peekNextInvoiceNumber()).toBe('006')
    expect(await allocateNextInvoiceNumber()).toBe('006')
    expect(await peekNextInvoiceNumber()).toBe('007')
  })

  it('does not reuse a number when the stored counter is behind issued invoices', async () => {
    await writeFile(
      paths.students,
      JSON.stringify([{ id: 'student-1', name: 'Ella', paymentInvoices: [{ number: '005' }] }]),
      'utf8',
    )
    await writeFile(paths.sequence, JSON.stringify({ next: 1 }), 'utf8')

    expect(await allocateNextInvoiceNumber()).toBe('006')
  })

  it('does not reset a corrupt sequence file to 001', async () => {
    await writeFile(
      paths.students,
      JSON.stringify([{ id: 'student-1', name: 'Ella', paymentInvoices: [{ number: '005' }] }]),
      'utf8',
    )
    await writeFile(paths.sequence, '{not-json', 'utf8')

    await expect(allocateNextInvoiceNumber()).rejects.toThrow()
  })

  it('keeps a restored counter ahead of invoices already on the roster', async () => {
    await writeFile(
      paths.students,
      JSON.stringify([{ id: 'student-1', name: 'Ella', paymentInvoices: [{ number: '005' }] }]),
      'utf8',
    )

    expect(await writeInvoiceSequenceNext(2)).toBe(6)
    expect(await peekNextInvoiceNumber()).toBe('006')
  })
})
