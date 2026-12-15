'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { AlertTriangle, Building2, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  DEFAULT_PAY_CURRENCY,
  formatNoticeHoursHint,
  formatUsdCents,
  parseNoticeHoursInput,
  parseUsdRateInput,
  PAY_CURRENCY_OPTIONS,
  PRIVATE_BILLING_GROUP,
  type StudentPaymentAgreementPatch,
} from '@/lib/students/payment-agreement'
import { buildScheduleStudentHref } from '@/lib/schedule/schedule-student-link'
import { updateStudentPaymentAgreement } from '@/lib/students/selectors'
import type { StudentProfileView } from '@/lib/students/types'
import { cn } from '@/lib/utils'

interface PaymentAgreementSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  student: StudentProfileView
  studentId: string
  onDataUpdated?: () => void
}

const fieldClass =
  'w-full rounded-xl border border-border bg-[var(--surface-3)] px-3 py-2 text-sm tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/25 disabled:opacity-60'

function currencyChoices(current: string): string[] {
  const known = PAY_CURRENCY_OPTIONS as readonly string[]
  if (known.includes(current)) return [...PAY_CURRENCY_OPTIONS]
  return [current, ...PAY_CURRENCY_OPTIONS]
}

export function PaymentAgreementSheet({
  open,
  onOpenChange,
  student,
  studentId,
  onDataUpdated,
}: PaymentAgreementSheetProps) {
  const agreement = student.paymentAgreement
  const [groupKind, setGroupKind] = useState<'private' | 'school'>(agreement.isPrivate ? 'private' : 'school')
  const [schoolName, setSchoolName] = useState(agreement.schoolName ?? '')
  const [schoolError, setSchoolError] = useState('')
  const [rateText, setRateText] = useState(agreement.rateUsdLabel)
  const [rateError, setRateError] = useState('')
  const [payCurrency, setPayCurrency] = useState(agreement.payCurrency || DEFAULT_PAY_CURRENCY)
  const [noticeText, setNoticeText] = useState(String(agreement.noticeHours))
  const [noticeError, setNoticeError] = useState('')

  const schoolNameRef = useRef<HTMLInputElement>(null)
  const focusSchoolName = useRef(false)
  const schoolFocused = useRef(false)
  const rateFocused = useRef(false)
  const noticeFocused = useRef(false)

  useEffect(() => {
    setGroupKind(agreement.isPrivate ? 'private' : 'school')
  }, [agreement.isPrivate])

  useEffect(() => {
    if (schoolFocused.current) return
    if (agreement.schoolName) setSchoolName(agreement.schoolName)
  }, [agreement.schoolName])

  useEffect(() => {
    if (rateFocused.current) return
    setRateText(agreement.rateUsdLabel)
  }, [agreement.rateUsdLabel])

  useEffect(() => {
    setPayCurrency(agreement.payCurrency || DEFAULT_PAY_CURRENCY)
  }, [agreement.payCurrency])

  useEffect(() => {
    if (noticeFocused.current) return
    setNoticeText(String(agreement.noticeHours))
  }, [agreement.noticeHours])

  useEffect(() => {
    if (!focusSchoolName.current) return
    focusSchoolName.current = false
    schoolNameRef.current?.focus()
  }, [groupKind])

  const commit = (patch: StudentPaymentAgreementPatch): boolean => {
    const result = updateStudentPaymentAgreement(studentId, patch)
    if (!result.ok) {
      toast.error(result.error)
      return false
    }
    if (result.changed) onDataUpdated?.()
    return true
  }

  const choosePrivate = () => {
    setGroupKind('private')
    setSchoolError('')
    if (!commit({ billingGroup: PRIVATE_BILLING_GROUP })) {
      setGroupKind(agreement.isPrivate ? 'private' : 'school')
    }
  }

  const chooseSchool = () => {
    setGroupKind('school')
    setSchoolError('')
    const name = schoolName.trim().replace(/\s+/g, ' ')
    if (!name || name.toLowerCase() === PRIVATE_BILLING_GROUP) {
      focusSchoolName.current = true
      return
    }
    if (!commit({ billingGroup: name })) {
      setGroupKind(agreement.isPrivate ? 'private' : 'school')
    }
  }

  const commitSchoolName = () => {
    const name = schoolName.trim().replace(/\s+/g, ' ')
    if (!name) {
      setSchoolName(agreement.schoolName ?? '')
      setSchoolError('')
      setGroupKind('private')
      commit({ billingGroup: PRIVATE_BILLING_GROUP })
      return
    }
    if (name.toLowerCase() === PRIVATE_BILLING_GROUP) {
      setSchoolError('Private is the parent group. Type the school name.')
      return
    }
    setSchoolError('')
    setSchoolName(name)
    if (!commit({ billingGroup: name })) setSchoolName(agreement.schoolName ?? name)
  }

  const commitRate = () => {
    const parsed = parseUsdRateInput(rateText)
    if (!parsed.ok) {
      setRateError(parsed.error)
      return
    }
    setRateError('')
    if (!commit({ rateUsdCents: parsed.cents })) {
      setRateText(agreement.rateUsdLabel)
      return
    }
    setRateText(parsed.cents === null ? '' : formatUsdCents(parsed.cents))
  }

  const commitNotice = () => {
    const parsed = parseNoticeHoursInput(noticeText)
    if (!parsed.ok) {
      setNoticeError(parsed.error)
      return
    }
    setNoticeError('')
    if (!commit({ noticeHours: parsed.hours })) {
      setNoticeText(String(agreement.noticeHours))
      return
    }
    setNoticeText(String(parsed.hours))
  }

  const onEnterBlur = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    event.currentTarget.blur()
  }

  const parsedNotice = parseNoticeHoursInput(noticeText)
  const noticeHint = formatNoticeHoursHint(parsedNotice.ok ? parsedNotice.hours : agreement.noticeHours)
  const scheduleHref = buildScheduleStudentHref(studentId)
  const mixedLength = agreement.classLengthSource === 'mixed'
  const lengthBadge =
    agreement.classLengthMinutes != null
      ? `${agreement.classLengthMinutes} min`
      : mixedLength
        ? 'Mixed lengths'
        : null
  const showPrivateFields = groupKind === 'private'

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto bg-[var(--surface-2)] p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b border-border/70 px-5 py-5 pr-12 text-left">
          <SheetTitle className="text-[15px] tracking-tight">Agreement</SheetTitle>
          <SheetDescription>
            {showPrivateFields
              ? 'Billing group, rate, and notice. Your Alipay details are in Settings.'
              : 'School name only. This student is left off parent invoices.'}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 px-5 py-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[13px] font-semibold tracking-tight text-foreground">Billing group</h3>
              <Badge variant={groupKind === 'school' ? 'secondary' : 'info'}>
                {groupKind === 'school' ? agreement.schoolName || 'School' : 'Private'}
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <label
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 transition-colors',
                  groupKind === 'private'
                    ? 'border-[color:color-mix(in_oklab,var(--brand-blue)_45%,transparent)] bg-[color:color-mix(in_oklab,var(--brand-blue)_8%,transparent)]'
                    : 'border-border hover:bg-foreground/[0.03]',
                )}
              >
                <input
                  type="radio"
                  className="sr-only"
                  name={`billing-group-${studentId}`}
                  value="private"
                  checked={groupKind === 'private'}
                  onChange={choosePrivate}
                />
                <UserRound className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-foreground">Private</span>
                  <span className="block text-xs text-muted-foreground">Parent pays</span>
                </span>
              </label>
              <label
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 transition-colors',
                  groupKind === 'school'
                    ? 'border-[color:color-mix(in_oklab,var(--brand-blue)_45%,transparent)] bg-[color:color-mix(in_oklab,var(--brand-blue)_8%,transparent)]'
                    : 'border-border hover:bg-foreground/[0.03]',
                )}
              >
                <input
                  type="radio"
                  className="sr-only"
                  name={`billing-group-${studentId}`}
                  value="school"
                  checked={groupKind === 'school'}
                  onChange={chooseSchool}
                />
                <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-foreground">School</span>
                  <span className="block text-xs text-muted-foreground">Company later</span>
                </span>
              </label>
            </div>
            {groupKind === 'school' ? (
              <div className="space-y-1.5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">School name</span>
                  <input
                    ref={schoolNameRef}
                    className={fieldClass}
                    value={schoolName}
                    aria-invalid={schoolError ? true : undefined}
                    autoComplete="off"
                    placeholder="School name"
                    onFocus={() => {
                      schoolFocused.current = true
                    }}
                    onBlur={() => {
                      schoolFocused.current = false
                      commitSchoolName()
                    }}
                    onChange={(event) => {
                      setSchoolName(event.target.value)
                      if (schoolError) setSchoolError('')
                    }}
                    onKeyDown={onEnterBlur}
                  />
                </label>
                {schoolError ? <p className="text-xs text-destructive">{schoolError}</p> : null}
                {!agreement.onParentInvoices && agreement.schoolName ? (
                  <p className="text-xs font-medium text-foreground">Left off parent invoices.</p>
                ) : null}
              </div>
            ) : null}
          </div>

          {showPrivateFields ? (
            <>
              <div className="space-y-4 border-t border-border/70 pt-6">
                <h3 className="text-[13px] font-semibold tracking-tight text-foreground">Rate</h3>
                <p className="text-xs text-muted-foreground">{agreement.rateFieldHint}</p>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{agreement.rateFieldLabel}</span>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
                      $
                    </span>
                    <input
                      className={cn(fieldClass, 'pl-7')}
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="17.50"
                      aria-invalid={rateError ? true : undefined}
                      value={rateText}
                      onFocus={() => {
                        rateFocused.current = true
                      }}
                      onBlur={() => {
                        rateFocused.current = false
                        commitRate()
                      }}
                      onChange={(event) => {
                        setRateText(event.target.value)
                        if (rateError) setRateError('')
                      }}
                      onKeyDown={onEnterBlur}
                    />
                  </div>
                  {rateError ? <p className="text-xs text-destructive">{rateError}</p> : null}
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">Pay currency</span>
                  <select
                    className={fieldClass}
                    value={payCurrency}
                    onChange={(event) => {
                      const next = event.target.value
                      setPayCurrency(next)
                      if (!commit({ payCurrency: next })) setPayCurrency(agreement.payCurrency)
                    }}
                  >
                    {currencyChoices(payCurrency).map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">Free-cancel notice</span>
                  <span className="flex items-center gap-2">
                    <input
                      className={cn(fieldClass, 'max-w-[5.5rem]')}
                      inputMode="numeric"
                      autoComplete="off"
                      aria-invalid={noticeError ? true : undefined}
                      value={noticeText}
                      onFocus={() => {
                        noticeFocused.current = true
                      }}
                      onBlur={() => {
                        noticeFocused.current = false
                        commitNotice()
                      }}
                      onChange={(event) => {
                        setNoticeText(event.target.value)
                        if (noticeError) setNoticeError('')
                      }}
                      onKeyDown={onEnterBlur}
                    />
                    <span className="text-sm text-muted-foreground">hours</span>
                  </span>
                  {noticeError ? <p className="text-xs text-destructive">{noticeError}</p> : null}
                  <p className="text-xs text-muted-foreground">{noticeHint}</p>
                </label>
              </div>

              <div className="space-y-2 border-t border-border/70 pt-6">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[13px] font-semibold tracking-tight text-foreground">Regular class</h3>
                  {lengthBadge ? (
                    <Badge variant={mixedLength ? 'warning' : 'secondary'}>{lengthBadge}</Badge>
                  ) : (
                    <Badge variant="outline">No weekly time</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">From Schedule. Length prices the rate.</p>
                {agreement.regularClassLines.length > 0 ? (
                  <ul className="space-y-1.5">
                    {agreement.regularClassLines.map((line) => (
                      <li
                        key={line}
                        className="rounded-lg bg-foreground/[0.03] px-3 py-2 text-[13px] font-medium text-foreground"
                      >
                        {line}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[13px] text-muted-foreground">No weekly time yet.</p>
                )}
                {mixedLength ? (
                  <div className="flex items-start gap-2 rounded-lg border border-[color:color-mix(in_oklab,var(--status-warn)_30%,transparent)] bg-[color:color-mix(in_oklab,var(--status-warn)_8%,transparent)] px-3 py-2 text-xs text-foreground">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-warn)]" aria-hidden />
                    <span>
                      More than one length.{' '}
                      <Link href={scheduleHref} className="font-semibold underline-offset-2 hover:underline">
                        Fix on Schedule
                      </Link>
                    </span>
                  </div>
                ) : (
                  <Link
                    href={scheduleHref}
                    className="inline-flex text-xs font-medium text-foreground underline-offset-2 hover:underline"
                  >
                    Change on Schedule
                  </Link>
                )}
              </div>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}
