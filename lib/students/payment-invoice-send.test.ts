import { beforeEach, describe, expect, it } from 'vitest'
import { getStudents, saveStudents } from '@/lib/storage'
import { completedClassInvoiceBillingMark } from '@/lib/students/payment-invoice'
import {
  getStudentProfileView,
  getStudentsListView,
  markStudentPaymentInvoicePaid,
  sendStudentPaymentInvoice,
  startStudentPaymentDraft,
  deleteStudentPaymentInvoice,
} from '@/lib/students/selectors'
import type { StudentClassSession, StudentRecord } from '@/lib/types'

class LocalStorageMock {
  private map = new Map<string, string>()

  clear() {
    this.map.clear()
  }

  getItem(key: string) {
    return this.map.has(key) ? (this.map.get(key) ?? null) : null
  }

  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null
  }

  removeItem(key: string) {
    this.map.delete(key)
  }

  setItem(key: string, value: string) {
    this.map.set(key, value)
  }

  get length() {
    return this.map.size
  }
}

function session(
  id: string,
  scheduledFor: string,
  status: StudentClassSession['status'],
): StudentClassSession {
  return {
    id,
    title: 'Lesson',
    scheduledFor,
    durationMin: 25,
    status,
    goals: [],
    activities: [],
    plannedVocabulary: [],
    introducedWords: [],
    practicedWords: [],
    reviewedWords: [],
    learnedWords: [],
  }
}

beforeEach(() => {
  const storage = new LocalStorageMock()
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    writable: true,
    configurable: true,
  })
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: storage },
    writable: true,
    configurable: true,
  })

  const now = '2026-12-02T10:00:00.000Z'
  const student: StudentRecord = {
    id: 'student-1',
    name: 'Ella',
    createdAt: now,
    updatedAt: now,
    assignedQuizIds: [],
    rosterStatus: 'active',
    timeZone: 'Asia/Shanghai',
    paymentAgreement: {
      billingGroup: 'private',
      rateUsdCents: 1750,
      payCurrency: 'RMB',
      noticeHours: 24,
      paidThroughMonth: '2026-11',
    },
    scheduledClasses: [
      session('dec-1', '2026-12-02T10:00:00.000Z', 'completed'),
      session('dec-2', '2026-12-09T10:00:00.000Z', 'planned'),
    ],
  }
  saveStudents([student])
})

describe('send / mark paid / void', () => {
  it('sends a draft, freezes amounts, clears draft, and marks the roster unpaid', () => {
    expect(startStudentPaymentDraft('student-1', { kind: 'month', monthKey: '2026-12' })).toEqual({
      ok: true,
      changed: true,
    })
    expect(getStudentsListView().find((row) => row.id === 'student-1')?.paymentMarker).toBe('draft')

    const sent = sendStudentPaymentInvoice('student-1', {
      number: '001',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
      sentAt: '2026-12-02T12:00:00.000Z',
    })
    expect(sent.ok).toBe(true)
    if (!sent.ok) return
    expect(sent.invoice.totalUsdCents).toBe(3500)
    expect(sent.invoice.totalPayMinor).toBe(25_200)
    expect(sent.invoice.coveredClassIds).toEqual(['dec-1', 'dec-2'])

    const stored = getStudents().find((row) => row.id === 'student-1')
    expect(stored?.paymentDraft).toBeUndefined()
    expect(stored?.paymentInvoices).toHaveLength(1)

    const profile = getStudentProfileView('student-1')
    expect(profile?.paymentDraft).toBeNull()
    expect(profile?.paymentInvoices[0]?.numberLabel).toBe('#001')
    expect(profile?.paymentMarker).toBe('unpaid')

    expect(
      completedClassInvoiceBillingMark({
        onParentInvoices: true,
        status: 'completed',
        classId: 'dec-1',
        invoices: stored!.paymentInvoices!,
      }),
    ).toEqual({ invoiceNumber: '001' })
  })

  it('deletes an unpaid invoice; paid invoices cannot be deleted', () => {
    startStudentPaymentDraft('student-1', { kind: 'month', monthKey: '2026-12' })
    sendStudentPaymentInvoice('student-1', {
      number: '001',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
    })

    expect(deleteStudentPaymentInvoice('student-1', '001')).toEqual({ ok: true, changed: true })
    expect(getStudents().find((row) => row.id === 'student-1')?.paymentInvoices ?? []).toEqual([])

    expect(startStudentPaymentDraft('student-1', { kind: 'month', monthKey: '2026-12' })).toEqual({
      ok: true,
      changed: true,
    })
    sendStudentPaymentInvoice('student-1', {
      number: '002',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
    })
    expect(
      markStudentPaymentInvoicePaid('student-1', '002', {
        paidAt: '2026-12-03T00:00:00.000Z',
        amountReceivedMinor: 25_200,
      }),
    ).toEqual({ ok: true, changed: true })
    expect(getStudentsListView().find((row) => row.id === 'student-1')?.paymentMarker).toBeNull()
    expect(deleteStudentPaymentInvoice('student-1', '002')).toEqual({
      ok: false,
      error: 'Paid invoices cannot be deleted.',
    })
  })

  it('refuses to send a number that is already on the roster', () => {
    startStudentPaymentDraft('student-1', { kind: 'month', monthKey: '2026-12' })
    sendStudentPaymentInvoice('student-1', {
      number: '001',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
    })
    expect(startStudentPaymentDraft('student-1', { kind: 'month', monthKey: '2026-12' })).toEqual({
      ok: false,
      error: 'No classes on that month to draft.',
    })

    const students = getStudents()
    students.push({
      ...students[0]!,
      id: 'student-2',
      name: 'Parker',
      paymentDraft: {
        kind: 'month',
        monthKey: '2026-12',
        waivedClassIds: [],
        updatedAt: '2026-12-02T10:00:00.000Z',
      },
      paymentInvoices: [],
      scheduledClasses: [session('p-1', '2026-12-03T10:00:00.000Z', 'planned')],
    })
    saveStudents(students)

    expect(
      sendStudentPaymentInvoice('student-2', {
        number: '001',
        teacherName: 'Teacher Ricky',
        teacherEmail: 'ricky@example.com',
        fxRate: 7.2,
        fxRateDate: '2026-12-02',
      }),
    ).toEqual({ ok: false, error: 'That invoice number is already used.' })
    expect(getStudents().find((row) => row.id === 'student-2')?.paymentInvoices ?? []).toEqual([])
  })

  it('a later rate edit does not change a sent invoice', () => {
    startStudentPaymentDraft('student-1', { kind: 'month', monthKey: '2026-12' })
    sendStudentPaymentInvoice('student-1', {
      number: '001',
      teacherName: 'Teacher Ricky',
      teacherEmail: 'ricky@example.com',
      fxRate: 7.2,
      fxRateDate: '2026-12-02',
    })
    const before = getStudents().find((row) => row.id === 'student-1')!.paymentInvoices![0]!

    const students = getStudents()
    const idx = students.findIndex((row) => row.id === 'student-1')
    students[idx] = {
      ...students[idx]!,
      paymentAgreement: {
        ...students[idx]!.paymentAgreement!,
        rateUsdCents: 2000,
      },
    }
    saveStudents(students)

    const after = getStudents().find((row) => row.id === 'student-1')!.paymentInvoices![0]!
    expect(after.totalUsdCents).toBe(before.totalUsdCents)
    expect(after.totalPayMinor).toBe(before.totalPayMinor)
    expect(after.rateUsdCents).toBe(1750)
  })
})
