'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Copy, Download, ImageIcon } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/page-header'
import { PaymentDraftSheet } from '@/components/students/payment-draft-sheet'
import {
  teacherStatusChipClass,
  teacherStatusChipToneClass,
} from '@/components/teacher-chrome'
import { Button } from '@/components/ui/button'
import {
  ensureStudentRecordsHydrated,
  STUDENT_RECORDS_HYDRATED_EVENT,
} from '@/lib/local-data/student-records-client'
import { daysAheadToCover } from '@/lib/schedule/month-view-layout'
import { resolveStudentTimeZone, zonedDateKeyToday } from '@/lib/schedule/zoned-time'
import {
  DEFAULT_PAY_CURRENCY,
  resolveStudentPaymentAgreement,
} from '@/lib/students/payment-agreement'
import {
  buildPaymentDraftMonthCalendar,
  buildPaymentDraftView,
  endOfBillingMonthDate,
  nextMonthDraftTargetKey,
  type PaymentDraftMonthCalendar,
} from '@/lib/students/payment-draft'
import { formatPayMinor, payMinorFromUsdCents } from '@/lib/students/payment-fx'
import {
  copyInvoicePasteMessage,
  downloadInvoiceArtifactFile,
  issueStudentPaymentDraft,
  markInvoicePaidFromForm,
} from '@/lib/students/payment-invoice-actions-client'
import {
  coveredClassIdsFromInvoices,
  isTeacherPaymentProfileComplete,
  paymentInvoiceToView,
  resolveStudentPaymentInvoices,
} from '@/lib/students/payment-invoice'
import {
  buildInvoicesOverviewQueue,
  filterInvoicesOverviewRows,
  invoicesOverviewEmptyMessage,
  invoicesOverviewHeaderCounts,
  type InvoicesOverviewFilter,
  type InvoicesOverviewRow,
  type InvoicesOverviewRowKind,
} from '@/lib/students/invoices-overview'
import { resolveStudentAvatarUrl } from '@/lib/students/student-avatar-url'
import {
  fetchPaymentFxQuote,
  fetchTeacherPaymentProfile,
  type TeacherPaymentProfile,
} from '@/lib/students/teacher-payment-client'
import type { StudentPaymentInvoiceView } from '@/lib/students/types'
import { getStudents } from '@/lib/storage'
import {
  discardStudentPaymentDraft,
  generateScheduledClassesWindow,
  setStudentPaymentDraftClassWaived,
  startStudentPaymentDraft,
  STUDENT_LOCAL_DATA_CHANGED_EVENT,
} from '@/lib/students/selectors'
import { cn } from '@/lib/utils'

const FILTERS: Array<{ value: InvoicesOverviewFilter; label: string }> = [
  { value: 'needs_send', label: 'Needs send' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'all', label: 'All actionable' },
]

const fieldClass =
  'w-full rounded-xl border border-border bg-[var(--surface-3)] px-3 py-2 text-sm tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/25 disabled:opacity-60'

function statusChipTone(kind: InvoicesOverviewRowKind): 'info' | 'warn' | 'quiet' {
  if (kind === 'draft') return 'info'
  if (kind === 'unpaid') return 'warn'
  return 'quiet'
}

function StatusChip({ kind, label }: { kind: InvoicesOverviewRowKind; label: string }) {
  return (
    <span className={cn(teacherStatusChipClass, teacherStatusChipToneClass[statusChipTone(kind)])}>
      {label}
    </span>
  )
}

function filterTabCount(rows: InvoicesOverviewRow[], filter: InvoicesOverviewFilter): number {
  return filterInvoicesOverviewRows(rows, filter).length
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function OverviewStudentAvatar({
  studentId,
  name,
  avatarUrl,
  size = 'sm',
}: {
  studentId: string
  name: string
  avatarUrl?: string
  size?: 'sm' | 'md'
}) {
  const [failed, setFailed] = useState(false)
  const src = resolveStudentAvatarUrl(studentId, avatarUrl)
  const sizeClass = size === 'md' ? 'h-8 w-8' : 'h-7 w-7'
  const textClass = size === 'md' ? 'text-[11px]' : 'text-[10px]'

  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden rounded-full bg-[var(--surface-3)] ring-1 ring-border/60',
        sizeClass,
      )}
    >
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className={cn('chrome-avatar flex h-full w-full items-center justify-center', textClass)}
          aria-hidden
        >
          {initialsFromName(name)}
        </div>
      )}
    </div>
  )
}

function ensureLookAheadClassesGenerated(now: Date) {
  let days = 30
  for (const student of getStudents()) {
    const monthKey = nextMonthDraftTargetKey(resolveStudentTimeZone(student), now)
    if (!monthKey) continue
    const end = endOfBillingMonthDate(monthKey)
    if (end) days = Math.max(days, daysAheadToCover(end))
  }
  generateScheduledClassesWindow(days)
}

function findUnpaidInvoiceView(
  studentId: string,
  invoiceNumber: string,
): StudentPaymentInvoiceView | null {
  const student = getStudents().find((row) => row.id === studentId)
  if (!student) return null
  const invoice = resolveStudentPaymentInvoices(student.paymentInvoices).find(
    (row) => row.number === invoiceNumber && row.status === 'sent',
  )
  return invoice ? paymentInvoiceToView(invoice) : null
}

function findStudentTimeZone(studentId: string): string {
  const student = getStudents().find((row) => row.id === studentId)
  return student ? resolveStudentTimeZone(student) : 'UTC'
}

export function InvoicesOverviewPage() {
  const router = useRouter()
  const [recordsReady, setRecordsReady] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)
  const [filter, setFilter] = useState<InvoicesOverviewFilter>('needs_send')
  const [rows, setRows] = useState<InvoicesOverviewRow[]>([])
  const [teacherProfile, setTeacherProfile] = useState<TeacherPaymentProfile>({
    name: '',
    email: '',
    signaturePath: null,
    alipayQrPath: null,
  })
  const [profileLoaded, setProfileLoaded] = useState(false)
  const [sendBusyStudentId, setSendBusyStudentId] = useState<string | null>(null)
  const [createDraftBusyStudentId, setCreateDraftBusyStudentId] = useState<string | null>(null)
  const [downloadBusyKey, setDownloadBusyKey] = useState<string | null>(null)
  const [paidForKey, setPaidForKey] = useState<string | null>(null)
  const [paidDateText, setPaidDateText] = useState('')
  const [paidAmountText, setPaidAmountText] = useState('')
  const [draftSheetStudentId, setDraftSheetStudentId] = useState<string | null>(null)
  const [fxPreview, setFxPreview] = useState<{ rate: number; rateDate: string } | null>(null)
  const [fxError, setFxError] = useState('')
  const [fxBusy, setFxBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    void ensureStudentRecordsHydrated().then(() => {
      if (!cancelled) setRecordsReady(true)
    })
    const bump = () => setReloadTick((tick) => tick + 1)
    window.addEventListener(STUDENT_RECORDS_HYDRATED_EVENT, bump)
    window.addEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, bump)
    return () => {
      cancelled = true
      window.removeEventListener(STUDENT_RECORDS_HYDRATED_EVENT, bump)
      window.removeEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, bump)
    }
  }, [])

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
    if (!recordsReady) return
    const now = new Date()
    ensureLookAheadClassesGenerated(now)
    setRows(buildInvoicesOverviewQueue(getStudents(), now))
  }, [recordsReady, reloadTick])

  const profileComplete = isTeacherPaymentProfileComplete(teacherProfile)
  const showProfileWarn = profileLoaded && !profileComplete
  const visible = filterInvoicesOverviewRows(rows, filter)
  const emptyMessage = invoicesOverviewEmptyMessage(filter, rows.length)
  const headerCounts = recordsReady ? invoicesOverviewHeaderCounts(rows) : ''

  const draftSheetContext = useMemo(() => {
    if (!draftSheetStudentId || !recordsReady) return null
    // reloadTick keeps the sheet in sync after waive / discard / issue.
    void reloadTick
    const student = getStudents().find((row) => row.id === draftSheetStudentId)
    if (!student) return null
    const agreement = resolveStudentPaymentAgreement(student.paymentAgreement)
    if (!agreement.onParentInvoices) return null
    const invoices = resolveStudentPaymentInvoices(student.paymentInvoices)
    const draftBuilt = buildPaymentDraftView({
      onParentInvoices: true,
      draft: student.paymentDraft,
      rateUsdCents: agreement.rateUsdCents,
      timeZone: student.timeZone,
      classes: student.scheduledClasses ?? [],
      coveredClassIds: coveredClassIdsFromInvoices(invoices),
    })
    if (!draftBuilt) return null
    const monthCalendars: Record<string, PaymentDraftMonthCalendar> = {}
    for (const month of draftBuilt.months) {
      const calendar = buildPaymentDraftMonthCalendar({
        monthKey: month.monthKey,
        timeZone: student.timeZone,
        classes: student.scheduledClasses ?? [],
      })
      if (calendar) monthCalendars[month.monthKey] = calendar
    }
    return {
      studentId: student.id,
      agreement,
      draftBuilt,
      monthCalendars,
      payCurrency: agreement.payCurrency || DEFAULT_PAY_CURRENCY,
    }
  }, [draftSheetStudentId, recordsReady, reloadTick])

  useEffect(() => {
    if (!draftSheetContext) {
      setFxPreview(null)
      setFxError('')
      setFxBusy(false)
      return
    }
    let cancelled = false
    setFxBusy(true)
    setFxError('')
    void fetchPaymentFxQuote(draftSheetContext.payCurrency).then((result) => {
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
  }, [draftSheetContext?.studentId, draftSheetContext?.payCurrency])

  useEffect(() => {
    if (draftSheetStudentId && !draftSheetContext) setDraftSheetStudentId(null)
  }, [draftSheetStudentId, draftSheetContext])

  const draftPayPreview = useMemo(() => {
    if (!draftSheetContext || draftSheetContext.draftBuilt.totalUsdCents === null || !fxPreview) {
      return null
    }
    const fen = payMinorFromUsdCents(draftSheetContext.draftBuilt.totalUsdCents, fxPreview.rate)
    if (fen === null) return null
    return { fen, label: formatPayMinor(fen) }
  }, [draftSheetContext, fxPreview])

  const draftSheetSendBusy =
    draftSheetContext !== null && sendBusyStudentId === draftSheetContext.studentId

  const canSendDraftSheet =
    Boolean(draftSheetContext) &&
    draftSheetContext !== null &&
    draftSheetContext.draftBuilt.chargedClassCount > 0 &&
    draftSheetContext.draftBuilt.totalUsdCents !== null &&
    profileComplete &&
    fxPreview !== null &&
    !draftSheetSendBusy

  const openStudentPayments = (href: string) => {
    router.push(href)
  }

  const openDraftSheet = (studentId: string) => {
    setDraftSheetStudentId(studentId)
  }

  const handleRowActivate = (row: InvoicesOverviewRow) => {
    if (row.kind === 'draft') {
      openDraftSheet(row.studentId)
      return
    }
    openStudentPayments(row.href)
  }

  const handleMarkSent = async (studentId: string) => {
    if (sendBusyStudentId) return
    setSendBusyStudentId(studentId)
    try {
      const result = await issueStudentPaymentDraft({
        studentId,
        teacherProfile,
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
      setDraftSheetStudentId(null)
    } finally {
      setSendBusyStudentId(null)
    }
  }

  const discardDraftSheet = () => {
    if (!draftSheetContext) return
    const result = discardStudentPaymentDraft(draftSheetContext.studentId)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setDraftSheetStudentId(null)
  }

  const setDraftClassWaived = (classId: string, waived: boolean) => {
    if (!draftSheetContext) return
    const result = setStudentPaymentDraftClassWaived(
      draftSheetContext.studentId,
      classId,
      waived,
    )
    if (!result.ok) {
      toast.error(result.error)
    }
  }

  const refreshDraftFx = async () => {
    if (!draftSheetContext) return
    setFxBusy(true)
    setFxError('')
    const result = await fetchPaymentFxQuote(draftSheetContext.payCurrency)
    setFxBusy(false)
    if (!result.ok || result.rate === undefined || !result.rateDate) {
      setFxPreview(null)
      setFxError(result.error ?? 'Could not fetch the exchange rate.')
      return
    }
    setFxPreview({ rate: result.rate, rateDate: result.rateDate })
  }

  const handleCreateDraft = (row: InvoicesOverviewRow) => {
    if (row.kind !== 'needs_draft' || !row.periodKey || createDraftBusyStudentId) return
    setCreateDraftBusyStudentId(row.studentId)
    try {
      const result = startStudentPaymentDraft(row.studentId, {
        kind: 'month',
        monthKey: row.periodKey,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`Draft started for ${row.periodLabel}.`)
      openDraftSheet(row.studentId)
    } finally {
      setCreateDraftBusyStudentId(null)
    }
  }

  const handleCopy = async (row: InvoicesOverviewRow) => {
    if (row.kind !== 'unpaid' || !row.invoiceNumber) return
    const invoice = findUnpaidInvoiceView(row.studentId, row.invoiceNumber)
    if (!invoice) {
      toast.error('Invoice not found.')
      return
    }
    const result = await copyInvoicePasteMessage(invoice.pasteMessage)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Copied.')
  }

  const handleDownload = async (row: InvoicesOverviewRow, format: 'pdf' | 'png') => {
    if (row.kind !== 'unpaid' || !row.invoiceNumber) return
    const busyKey = `${row.id}:${format}`
    setDownloadBusyKey(busyKey)
    try {
      const invoice = findUnpaidInvoiceView(row.studentId, row.invoiceNumber)
      if (!invoice) {
        toast.error('Invoice not found.')
        return
      }
      const result = await downloadInvoiceArtifactFile(invoice, format)
      if (!result.ok) toast.error(result.error)
    } finally {
      setDownloadBusyKey(null)
    }
  }

  const openMarkPaid = (row: InvoicesOverviewRow) => {
    if (row.kind !== 'unpaid' || !row.invoiceNumber) return
    const invoice = findUnpaidInvoiceView(row.studentId, row.invoiceNumber)
    if (!invoice) {
      toast.error('Invoice not found.')
      return
    }
    setPaidForKey(row.id)
    setPaidDateText(zonedDateKeyToday(findStudentTimeZone(row.studentId)))
    setPaidAmountText(invoice.totalPayLabel)
  }

  const commitMarkPaid = (row: InvoicesOverviewRow) => {
    if (!row.invoiceNumber) return
    const result = markInvoicePaidFromForm({
      studentId: row.studentId,
      invoiceNumber: row.invoiceNumber,
      paidDateText,
      paidAmountText,
    })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setPaidForKey(null)
    toast.success('Marked paid.')
  }

  const renderActions = (row: InvoicesOverviewRow, variant: 'table' | 'stack' = 'stack') => {
    if (row.kind === 'needs_draft') {
      const busy = createDraftBusyStudentId === row.studentId
      return (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            disabled={busy || !row.periodKey}
            onClick={(event) => {
              event.stopPropagation()
              handleCreateDraft(row)
            }}
          >
            {busy ? 'Creating…' : 'Create draft'}
          </Button>
        </div>
      )
    }

    if (row.kind === 'draft') {
      return (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            onClick={(event) => {
              event.stopPropagation()
              openDraftSheet(row.studentId)
            }}
          >
            Review
          </Button>
        </div>
      )
    }

    const markingPaid = paidForKey === row.id
    const pngBusy = downloadBusyKey === `${row.id}:png`
    const pdfBusy = downloadBusyKey === `${row.id}:pdf`

    return (
      <div className="flex flex-col items-end gap-2">
        <div className="flex flex-nowrap items-center justify-end gap-1.5">
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={pngBusy}
            aria-label="Download image"
            title="Download image"
            onClick={(event) => {
              event.stopPropagation()
              void handleDownload(row, 'png')
            }}
          >
            <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={pdfBusy}
            aria-label="Download PDF"
            title="Download PDF"
            onClick={(event) => {
              event.stopPropagation()
              void handleDownload(row, 'pdf')
            }}
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label="Copy WeChat message"
            title="Copy message"
            onClick={(event) => {
              event.stopPropagation()
              void handleCopy(row)
            }}
          >
            <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={(event) => {
              event.stopPropagation()
              openMarkPaid(row)
            }}
          >
            Mark paid
          </Button>
        </div>

        {markingPaid ? (
          <div
            className={cn(
              'space-y-2 rounded-lg border border-border bg-background px-3 py-3 text-left',
              variant === 'table' ? 'w-[22rem]' : 'w-full min-w-[16rem] sm:w-[22rem]',
            )}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <p className="text-xs font-medium text-foreground">Record payment</p>
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
              <label className="block w-full space-y-1 sm:w-auto">
                <span className="text-xs text-muted-foreground">Paid date</span>
                <input
                  type="date"
                  className={cn(fieldClass, 'sm:max-w-[11rem]')}
                  value={paidDateText}
                  onChange={(event) => setPaidDateText(event.target.value)}
                />
              </label>
              <label className="block w-full space-y-1 sm:w-auto">
                <span className="text-xs text-muted-foreground">Amount received</span>
                <input
                  className={cn(fieldClass, 'sm:max-w-[8rem]')}
                  inputMode="decimal"
                  value={paidAmountText}
                  onChange={(event) => setPaidAmountText(event.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => commitMarkPaid(row)}>
                  Save paid
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setPaidForKey(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    )
  }

  const renderStudentCell = (row: InvoicesOverviewRow) => (
    <div className="flex min-w-0 items-center gap-3">
      <OverviewStudentAvatar
        studentId={row.studentId}
        name={row.studentName}
        avatarUrl={row.avatarUrl}
        size="md"
      />
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="truncate text-[13px] font-semibold tracking-tight text-foreground">
            {row.studentName}
          </span>
          <StatusChip kind={row.kind} label={row.statusLabel} />
        </div>
        {row.invoiceNumber ? (
          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">#{row.invoiceNumber}</p>
        ) : row.nextHint ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{row.nextHint}</p>
        ) : null}
      </div>
    </div>
  )

  return (
    <div className="w-full">
      <PageHeader
        title="Invoices"
        titleClassName="text-3xl sm:text-4xl"
        description={headerCounts || 'Drafts to send and unpaid bills across private students.'}
        showDivider={false}
      />

      <div className="mt-4 space-y-4">
        {showProfileWarn ? (
          <div className="rounded-xl border border-[color:color-mix(in_oklab,var(--status-warn)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--status-warn)_8%,transparent)] px-3.5 py-3 text-[13px] text-foreground">
            Add payment details in{' '}
            <Link href="/settings" className="font-semibold underline-offset-2 hover:underline">
              Settings
            </Link>{' '}
            before you can issue from this list.
          </div>
        ) : null}

        <div
          role="tablist"
          aria-label="Filter invoice queue"
          className="flex flex-wrap items-center gap-5 border-b border-border"
        >
          {FILTERS.map((chip) => {
            const active = filter === chip.value
            const count = recordsReady ? filterTabCount(rows, chip.value) : null
            return (
              <button
                key={chip.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(chip.value)}
                className={cn(
                  '-mb-px flex items-center gap-2 border-b-2 pb-2.5 text-[13px] font-semibold tracking-tight transition-colors',
                  active
                    ? 'border-foreground text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {chip.label}
                {count !== null ? (
                  <span
                    className={cn(
                      'rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                      active
                        ? 'bg-foreground/[0.08] text-foreground'
                        : 'bg-foreground/[0.04] text-muted-foreground',
                    )}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        {!recordsReady ? (
          <div className="rounded-2xl border border-border bg-[var(--surface-2)] px-5 py-10 text-center text-[13px] text-muted-foreground">
            Loading invoices…
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-border bg-[var(--surface-2)] px-5 py-10 text-center text-[13px] text-muted-foreground">
            {emptyMessage}
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto rounded-2xl border border-border bg-[var(--surface-2)] md:block">
              <div
                role="table"
                className="grid w-full grid-cols-[max-content_max-content_max-content_max-content] items-center justify-between gap-x-10"
              >
                <div
                  role="row"
                  className="col-span-4 grid grid-cols-subgrid items-center border-b border-border/70"
                >
                  <div
                    role="columnheader"
                    className="py-3 pl-4 text-xs font-medium text-muted-foreground"
                  >
                    Student
                  </div>
                  <div role="columnheader" className="py-3 text-xs font-medium text-muted-foreground">
                    Period
                  </div>
                  <div
                    role="columnheader"
                    className="py-3 text-right text-xs font-medium text-muted-foreground"
                  >
                    Amount
                  </div>
                  <div role="columnheader" className="py-3 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </div>
                </div>
                {visible.map((row) => (
                  <div
                    key={row.id}
                    role="row"
                    tabIndex={0}
                    className="col-span-4 grid cursor-pointer grid-cols-subgrid items-center border-b border-border/60 last:border-b-0 hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03] focus-visible:outline-none"
                    onClick={() => handleRowActivate(row)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        handleRowActivate(row)
                      }
                    }}
                    aria-label={`${row.studentName}, ${row.statusLabel}, ${row.periodLabel}`}
                  >
                    <div role="cell" className="py-3.5 pl-4">
                      {renderStudentCell(row)}
                    </div>
                    <div role="cell" className="py-3.5 text-[13px] text-foreground">
                      {row.periodLabel}
                    </div>
                    <div
                      role="cell"
                      className="py-3.5 text-right text-[13px] font-semibold tabular-nums tracking-tight text-foreground"
                    >
                      {row.amountLabel}
                    </div>
                    <div
                      role="cell"
                      className="py-3.5 pr-4 text-right"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      {renderActions(row, 'table')}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <ul className="space-y-2 md:hidden">
              {visible.map((row) => (
                <li key={row.id}>
                  <div className="rounded-2xl border border-border bg-[var(--surface-2)] px-3.5 py-3">
                    <button
                      type="button"
                      className="block w-full text-left transition-colors hover:opacity-90"
                      onClick={() => handleRowActivate(row)}
                    >
                      {renderStudentCell(row)}
                      <div className="mt-2.5 flex items-baseline justify-between gap-3 pl-11">
                        <p className="text-[13px] text-muted-foreground">{row.periodLabel}</p>
                        <p className="text-[13px] font-semibold tabular-nums tracking-tight text-foreground">
                          {row.amountLabel}
                        </p>
                      </div>
                    </button>
                    <div className="mt-3 border-t border-border/70 pt-2.5">
                      {renderActions(row)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {draftSheetContext ? (
        <PaymentDraftSheet
          open={Boolean(draftSheetStudentId)}
          onOpenChange={(open) => {
            if (!open) setDraftSheetStudentId(null)
          }}
          draft={draftSheetContext.draftBuilt}
          monthCalendars={draftSheetContext.monthCalendars}
          payCurrency={draftSheetContext.payCurrency}
          profileComplete={profileComplete}
          profileLoaded={profileLoaded}
          fxPreview={fxPreview}
          fxError={fxError}
          fxBusy={fxBusy}
          draftPayPreview={draftPayPreview}
          canSendDraft={canSendDraftSheet}
          sendBusy={draftSheetSendBusy}
          onDiscard={discardDraftSheet}
          onSetClassWaived={setDraftClassWaived}
          onRefreshFx={() => {
            void refreshDraftFx()
          }}
          onSend={() => {
            void handleMarkSent(draftSheetContext.studentId)
          }}
        />
      ) : null}
    </div>
  )
}
