'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FilePlus2, Settings2 } from 'lucide-react'
import { toast } from 'sonner'
import { PaymentAgreementSheet } from '@/components/students/payment-agreement-sheet'
import { PaymentDraftSheet } from '@/components/students/payment-draft-sheet'
import { PaymentInvoicePreviewDialog } from '@/components/students/payment-invoice-preview-dialog'
import { PaymentInvoicesTable } from '@/components/students/payment-invoices-table'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { DEFAULT_PAY_CURRENCY } from '@/lib/students/payment-agreement'
import { formatBillingMonthLabel } from '@/lib/students/payment-catch-up'
import {
  buildPaymentDraftMonthCalendar,
  buildPaymentDraftView,
  nextBillingMonthKey,
  type PaymentDraftMonthCalendar,
} from '@/lib/students/payment-draft'
import { formatPayMinor, payMinorFromUsdCents } from '@/lib/students/payment-fx'
import {
  coveredClassIdsFromInvoices,
  isTeacherPaymentProfileComplete,
} from '@/lib/students/payment-invoice'
import {
  buildPaymentInvoiceTableRows,
  defaultPaymentInvoiceTableFilter,
  isPaymentsSettledEmpty,
  paymentsAgreementSetupGap,
  type PaymentInvoiceTableFilter,
} from '@/lib/students/payment-invoice-table'
import { zonedDateKeyToday } from '@/lib/schedule/zoned-time'
import {
  discardStudentPaymentDraft,
  ensureNextMonthPaymentDraft,
  setStudentPaymentDraftClassWaived,
  startStudentPaymentDraft,
  deleteStudentPaymentInvoice,
} from '@/lib/students/selectors'
import {
  copyInvoicePasteMessage,
  downloadInvoiceArtifactFile,
  issueStudentPaymentDraft,
  markInvoicePaidFromForm,
} from '@/lib/students/payment-invoice-actions-client'
import {
  fetchPaymentFxQuote,
  fetchTeacherPaymentProfile,
  type TeacherPaymentProfile,
} from '@/lib/students/teacher-payment-client'
import {
  downloadBlob,
  fetchInvoiceArtifactBlob,
} from '@/lib/students/payment-invoice-render-client'
import type { StudentPaymentInvoiceView, StudentProfileView } from '@/lib/students/types'
import { cn } from '@/lib/utils'

type InvoicePreviewCacheEntry = {
  url: string
  status: 'ready' | 'error'
  error?: string
}

interface StudentHomePaymentsSectionProps {
  student: StudentProfileView
  studentId: string
  onDataUpdated?: () => void
}

const fieldClass =
  'w-full rounded-xl border border-border bg-[var(--surface-3)] px-3 py-2 text-sm tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/25 disabled:opacity-60'

export function StudentHomePaymentsSection({
  student,
  studentId,
  onDataUpdated,
}: StudentHomePaymentsSectionProps) {
  const agreement = student.paymentAgreement
  const [agreementOpen, setAgreementOpen] = useState(false)
  const [createInvoiceOpen, setCreateInvoiceOpen] = useState(false)
  const [draftOpen, setDraftOpen] = useState(false)
  const [tableFilter, setTableFilter] = useState<PaymentInvoiceTableFilter>(() =>
    defaultPaymentInvoiceTableFilter(student.paymentInvoices),
  )
  const [draftMonthText, setDraftMonthText] = useState(() =>
    nextBillingMonthKey(student.timeZone),
  )
  const [teacherProfile, setTeacherProfile] = useState<TeacherPaymentProfile>({
    name: '',
    email: '',
    signaturePath: null,
    alipayQrPath: null,
  })
  const [profileLoaded, setProfileLoaded] = useState(false)
  const [fxPreview, setFxPreview] = useState<{
    rate: number
    rateDate: string
  } | null>(null)
  const [fxError, setFxError] = useState('')
  const [fxBusy, setFxBusy] = useState(false)
  const [sendBusy, setSendBusy] = useState(false)
  const [paidForNumber, setPaidForNumber] = useState<string | null>(null)
  const [paidDateText, setPaidDateText] = useState('')
  const [paidAmountText, setPaidAmountText] = useState('')
  const [previewNumber, setPreviewNumber] = useState<string | null>(null)
  const [previewCache, setPreviewCache] = useState<Record<string, InvoicePreviewCacheEntry>>({})
  const [previewLoading, setPreviewLoading] = useState<Record<string, boolean>>({})
  const previewCacheRef = useRef<Record<string, InvoicePreviewCacheEntry>>({})
  const previewInflightRef = useRef<Map<string, Promise<InvoicePreviewCacheEntry>>>(new Map())

  useEffect(() => {
    let cancelled = false
    void fetchTeacherPaymentProfile().then((result) => {
      if (cancelled) return
      setProfileLoaded(true)
      if (!result.ok) {
        toast.error(result.error ?? 'Could not load your payment profile.')
        return
      }
      setTeacherProfile(result.profile)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    setDraftMonthText(nextBillingMonthKey(student.timeZone))
  }, [student.timeZone, studentId])

  useEffect(() => {
    if (!agreement.onParentInvoices) return
    const result = ensureNextMonthPaymentDraft(studentId)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    if (result.changed) onDataUpdated?.()
    // Run when opening this student’s Payments — not on every parent re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed on student
  }, [studentId, agreement.onParentInvoices])

  useEffect(() => {
    previewCacheRef.current = previewCache
  }, [previewCache])

  useEffect(() => {
    return () => {
      for (const entry of Object.values(previewCacheRef.current)) {
        if (entry.url) URL.revokeObjectURL(entry.url)
      }
      previewCacheRef.current = {}
      previewInflightRef.current.clear()
    }
  }, [studentId])

  const coveredClassIds = useMemo(
    () =>
      coveredClassIdsFromInvoices(
        student.paymentInvoices.map((row) => ({
          status: row.status,
          coveredClassIds: row.coveredClassIds,
        })),
      ),
    [student.paymentInvoices],
  )

  const draftBuilt = useMemo(
    () =>
      buildPaymentDraftView({
        onParentInvoices: agreement.onParentInvoices,
        draft: student.paymentDraft,
        rateUsdCents: agreement.rateUsdCents,
        timeZone: student.timeZone,
        classes: student.scheduledClasses ?? [],
        coveredClassIds,
      }),
    [
      agreement.onParentInvoices,
      agreement.rateUsdCents,
      coveredClassIds,
      student.paymentDraft,
      student.scheduledClasses,
      student.timeZone,
    ],
  )

  const profileComplete = isTeacherPaymentProfileComplete(teacherProfile)

  const tableRows = useMemo(
    () =>
      buildPaymentInvoiceTableRows({
        draft: draftBuilt,
        invoices: student.paymentInvoices,
      }),
    [draftBuilt, student.paymentInvoices],
  )

  useEffect(() => {
    setTableFilter(defaultPaymentInvoiceTableFilter(student.paymentInvoices))
    // Default chip when opening this student — do not fight later filter clicks.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed on student
  }, [studentId])

  useEffect(() => {
    if (!draftBuilt) setDraftOpen(false)
  }, [draftBuilt])

  useEffect(() => {
    if (!draftBuilt || !agreement.onParentInvoices) return
    let cancelled = false
    setFxBusy(true)
    setFxError('')
    void fetchPaymentFxQuote(agreement.payCurrency || DEFAULT_PAY_CURRENCY).then((result) => {
      if (cancelled) return
      setFxBusy(false)
      if (!result.ok || result.rate === undefined || !result.rateDate) {
        setFxPreview(null)
        setFxError(result.error ?? 'Could not fetch the exchange rate.')
        return
      }
      setFxPreview({ rate: result.rate, rateDate: result.rateDate })
    })
    return () => {
      cancelled = true
    }
  }, [draftBuilt, agreement.onParentInvoices, agreement.payCurrency, studentId])

  const draftPayPreview = useMemo(() => {
    if (!draftBuilt || draftBuilt.totalUsdCents === null || !fxPreview) return null
    const fen = payMinorFromUsdCents(draftBuilt.totalUsdCents, fxPreview.rate)
    if (fen === null) return null
    return { fen, label: formatPayMinor(fen) }
  }, [draftBuilt, fxPreview])

  const draftMonthCalendars = useMemo(() => {
    if (!draftBuilt) return {} as Record<string, PaymentDraftMonthCalendar>
    const map: Record<string, PaymentDraftMonthCalendar> = {}
    for (const month of draftBuilt.months) {
      const calendar = buildPaymentDraftMonthCalendar({
        monthKey: month.monthKey,
        timeZone: student.timeZone,
        classes: student.scheduledClasses ?? [],
      })
      if (calendar) map[month.monthKey] = calendar
    }
    return map
  }, [draftBuilt, student.scheduledClasses, student.timeZone])

  const canSendDraft =
    Boolean(draftBuilt) &&
    draftBuilt !== null &&
    draftBuilt.chargedClassCount > 0 &&
    draftBuilt.totalUsdCents !== null &&
    profileComplete &&
    fxPreview !== null &&
    !sendBusy

  const openCreateInvoice = () => {
    setDraftMonthText(nextBillingMonthKey(student.timeZone))
    setCreateInvoiceOpen(true)
  }

  const makeMonthDraft = () => {
    const result = startStudentPaymentDraft(studentId, {
      kind: 'month',
      monthKey: draftMonthText,
    })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setCreateInvoiceOpen(false)
    setDraftOpen(true)
    if (result.changed) onDataUpdated?.()
  }

  const discardDraft = () => {
    const result = discardStudentPaymentDraft(studentId)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setDraftOpen(false)
    if (result.changed) onDataUpdated?.()
  }

  const setClassWaived = (classId: string, waived: boolean) => {
    const result = setStudentPaymentDraftClassWaived(studentId, classId, waived)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    if (result.changed) onDataUpdated?.()
  }

  const refreshFx = async () => {
    setFxBusy(true)
    setFxError('')
    const result = await fetchPaymentFxQuote(agreement.payCurrency || DEFAULT_PAY_CURRENCY)
    setFxBusy(false)
    if (!result.ok || result.rate === undefined || !result.rateDate) {
      setFxPreview(null)
      setFxError(result.error ?? 'Could not fetch the exchange rate.')
      return
    }
    setFxPreview({ rate: result.rate, rateDate: result.rateDate })
  }

  const sendDraft = async () => {
    if (!draftBuilt || !canSendDraft || !fxPreview) return
    setSendBusy(true)
    try {
      const result = await issueStudentPaymentDraft({
        studentId,
        teacherProfile,
        payCurrency: agreement.payCurrency || DEFAULT_PAY_CURRENCY,
      })
      if (result.fx !== undefined) {
        setFxPreview(result.fx)
        if (result.fx === null) {
          setFxError(result.ok ? '' : result.error)
        } else {
          setFxError('')
        }
      }
      if (!result.ok) {
        if (result.code === 'fx') {
          toast.error('Issue stays off until the rate loads.')
        } else {
          toast.error(result.error)
        }
        return
      }
      toast.success(`Issued ${result.invoiceNumber ? `#${result.invoiceNumber}` : 'invoice'}.`)
      setDraftOpen(false)
      onDataUpdated?.()
    } finally {
      setSendBusy(false)
    }
  }

  const openMarkPaid = (invoice: StudentPaymentInvoiceView) => {
    setPaidForNumber(invoice.number)
    setPaidDateText(zonedDateKeyToday(student.timeZone))
    setPaidAmountText(invoice.totalPayLabel)
  }

  const commitMarkPaid = () => {
    if (!paidForNumber) return
    const result = markInvoicePaidFromForm({
      studentId,
      invoiceNumber: paidForNumber,
      paidDateText,
      paidAmountText,
    })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setPaidForNumber(null)
    toast.success('Marked paid.')
    onDataUpdated?.()
  }

  const deleteInvoice = (invoiceNumber: string) => {
    const invoice = student.paymentInvoices.find((row) => row.number === invoiceNumber)
    const label = invoice?.numberLabel ?? `#${invoiceNumber}`
    if (
      !window.confirm(
        `Delete ${label}? It will be removed from the list and those classes can be billed again.`,
      )
    ) {
      return
    }
    const result = deleteStudentPaymentInvoice(studentId, invoiceNumber)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    if (paidForNumber === invoiceNumber) setPaidForNumber(null)
    if (previewNumber === invoiceNumber) setPreviewNumber(null)
    if (result.changed) {
      toast.success('Invoice deleted.')
      onDataUpdated?.()
    }
  }

  const copyPasteMessage = async (message: string) => {
    const result = await copyInvoicePasteMessage(message)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Copied.')
  }

  const ensureInvoicePngPreview = async (
    invoice: StudentPaymentInvoiceView,
    options?: { force?: boolean },
  ): Promise<InvoicePreviewCacheEntry> => {
    const number = invoice.number
    if (!options?.force) {
      const cached = previewCacheRef.current[number]
      if (cached?.status === 'ready') return cached
      const inflight = previewInflightRef.current.get(number)
      if (inflight) return inflight
    } else {
      const stale = previewCacheRef.current[number]
      if (stale?.url) URL.revokeObjectURL(stale.url)
      setPreviewCache((prev) => {
        const next = { ...prev }
        delete next[number]
        previewCacheRef.current = next
        return next
      })
      previewInflightRef.current.delete(number)
    }

    setPreviewLoading((prev) => ({ ...prev, [number]: true }))
    const task = (async (): Promise<InvoicePreviewCacheEntry> => {
      const result = await fetchInvoiceArtifactBlob(invoice, 'png')
      if (!result.ok) {
        const entry: InvoicePreviewCacheEntry = {
          url: '',
          status: 'error',
          error: result.error,
        }
        setPreviewCache((prev) => {
          const next = { ...prev, [number]: entry }
          previewCacheRef.current = next
          return next
        })
        setPreviewLoading((prev) => ({ ...prev, [number]: false }))
        previewInflightRef.current.delete(number)
        return entry
      }
      const url = URL.createObjectURL(result.blob)
      const entry: InvoicePreviewCacheEntry = { url, status: 'ready' }
      setPreviewCache((prev) => {
        const next = { ...prev, [number]: entry }
        previewCacheRef.current = next
        return next
      })
      setPreviewLoading((prev) => ({ ...prev, [number]: false }))
      previewInflightRef.current.delete(number)
      return entry
    })()
    previewInflightRef.current.set(number, task)
    return task
  }

  useEffect(() => {
    for (const invoice of student.paymentInvoices) {
      void ensureInvoicePngPreview(invoice)
    }
    // Prefetch when the invoice list identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed on invoice numbers
  }, [student.paymentInvoices.map((row) => row.number).join('|')])

  const downloadInvoiceArtifact = async (
    invoice: StudentPaymentInvoiceView,
    format: 'pdf' | 'png',
  ) => {
    if (format === 'png') {
      const entry = await ensureInvoicePngPreview(invoice)
      if (entry.status !== 'ready' || !entry.url) {
        toast.error(entry.error ?? 'Could not build the file.')
        return
      }
      try {
        const res = await fetch(entry.url)
        const blob = await res.blob()
        downloadBlob(blob, `invoice-${invoice.number}.png`)
      } catch {
        toast.error('Could not build the file.')
      }
      return
    }

    const result = await downloadInvoiceArtifactFile(invoice, 'pdf')
    if (!result.ok) toast.error(result.error)
  }

  const openInvoicePreview = (invoice: StudentPaymentInvoiceView) => {
    setPreviewNumber(invoice.number)
    void ensureInvoicePngPreview(invoice)
  }

  const previewInvoice =
    student.paymentInvoices.find((row) => row.number === previewNumber) ?? null
  const previewEntry = previewNumber ? previewCache[previewNumber] : undefined
  const previewImageUrl =
    previewEntry?.status === 'ready' && previewEntry.url ? previewEntry.url : null
  const previewImageLoading = previewNumber
    ? Boolean(previewLoading[previewNumber]) && !previewImageUrl
    : false
  const previewImageError =
    previewEntry?.status === 'error' ? previewEntry.error ?? 'Preview unavailable.' : null

  const settledEmpty = isPaymentsSettledEmpty({
    hasDraft: Boolean(draftBuilt),
    invoiceCount: student.paymentInvoices.length,
  })
  const agreementGap = paymentsAgreementSetupGap({
    rateUsdCents: agreement.rateUsdCents,
  })
  const showProfileWarn =
    agreement.onParentInvoices && profileLoaded && !profileComplete

  const invoiceToolbar = (
    <>
      {agreement.onParentInvoices && !draftBuilt && agreementGap !== 'rate' ? (
        <Button type="button" size="sm" onClick={openCreateInvoice}>
          <FilePlus2 aria-hidden />
          Create invoice
        </Button>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Agreement"
        title="Agreement"
        onClick={() => setAgreementOpen(true)}
      >
        <Settings2 aria-hidden />
      </Button>
    </>
  )

  return (
    <div className="w-full">
      {agreement.onParentInvoices ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-[var(--surface-2)]">
          <div className="space-y-4 px-5 py-5 sm:px-6">
            {showProfileWarn ? (
              <p className="text-xs text-[var(--status-warn)]">
                Add payment details in{' '}
                <Link href="/settings" className="font-semibold underline-offset-2 hover:underline">
                  Settings
                </Link>{' '}
                to issue.
              </p>
            ) : null}
            {settledEmpty ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[13px] text-muted-foreground">Nothing to bill right now.</p>
                  {agreementGap === 'rate' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="px-0 text-foreground underline-offset-2 hover:underline"
                      onClick={() => setAgreementOpen(true)}
                    >
                      Set rate in Agreement
                    </Button>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">{invoiceToolbar}</div>
              </div>
            ) : (
              <PaymentInvoicesTable
                rows={tableRows}
                filter={tableFilter}
                onFilterChange={setTableFilter}
                toolbar={invoiceToolbar}
                paidForNumber={paidForNumber}
                paidDateText={paidDateText}
                paidAmountText={paidAmountText}
                onPaidDateChange={setPaidDateText}
                onPaidAmountChange={setPaidAmountText}
                onOpenDraft={() => setDraftOpen(true)}
                onPreview={openInvoicePreview}
                onDownload={(invoice, format) => {
                  void downloadInvoiceArtifact(invoice, format)
                }}
                onCopyMessage={(message) => {
                  void copyPasteMessage(message)
                }}
                onOpenMarkPaid={openMarkPaid}
                onCommitMarkPaid={commitMarkPaid}
                onCancelMarkPaid={() => setPaidForNumber(null)}
                onDelete={deleteInvoice}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-foreground">No parent invoices.</p>
          {invoiceToolbar}
        </div>
      )}

      <PaymentAgreementSheet
        open={agreementOpen}
        onOpenChange={setAgreementOpen}
        student={student}
        studentId={studentId}
        onDataUpdated={onDataUpdated}
      />

      <Dialog open={createInvoiceOpen} onOpenChange={setCreateInvoiceOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Create invoice</DialogTitle>
            <DialogDescription>
              Start a draft for one calendar month. You can still remove classes before issuing.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor={`create-invoice-month-${studentId}`} className="text-xs font-medium text-muted-foreground">
              Month
            </label>
            <input
              id={`create-invoice-month-${studentId}`}
              type="month"
              className={cn(fieldClass, 'max-w-full')}
              value={draftMonthText}
              onChange={(event) => setDraftMonthText(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Defaults to {formatBillingMonthLabel(nextBillingMonthKey(student.timeZone))}.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateInvoiceOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={makeMonthDraft}>
              Create draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {draftBuilt ? (
        <PaymentDraftSheet
          open={draftOpen}
          onOpenChange={setDraftOpen}
          draft={draftBuilt}
          monthCalendars={draftMonthCalendars}
          payCurrency={agreement.payCurrency || DEFAULT_PAY_CURRENCY}
          profileComplete={profileComplete}
          profileLoaded={profileLoaded}
          fxPreview={fxPreview}
          fxError={fxError}
          fxBusy={fxBusy}
          draftPayPreview={draftPayPreview}
          canSendDraft={canSendDraft}
          sendBusy={sendBusy}
          onDiscard={discardDraft}
          onSetClassWaived={setClassWaived}
          onRefreshFx={() => {
            void refreshFx()
          }}
          onSend={() => {
            void sendDraft()
          }}
        />
      ) : null}

      <PaymentInvoicePreviewDialog
        invoice={previewInvoice}
        open={Boolean(previewInvoice)}
        onOpenChange={(open) => {
          if (!open) setPreviewNumber(null)
        }}
        imageUrl={previewImageUrl}
        imageLoading={previewImageLoading}
        imageError={previewImageError}
        onRetryImage={() => {
          if (!previewInvoice) return
          void ensureInvoicePngPreview(previewInvoice, { force: true })
        }}
        onDownloadImage={() => {
          if (!previewInvoice) return
          void downloadInvoiceArtifact(previewInvoice, 'png')
        }}
        onDownloadPdf={() => {
          if (!previewInvoice) return
          void downloadInvoiceArtifact(previewInvoice, 'pdf')
        }}
        onCopyMessage={() => {
          if (!previewInvoice) return
          void copyPasteMessage(previewInvoice.pasteMessage)
        }}
      />
    </div>
  )
}
