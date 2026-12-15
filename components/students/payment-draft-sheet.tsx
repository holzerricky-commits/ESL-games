'use client'

import Link from 'next/link'
import { ChevronDown, CircleHelp, FileText, Gift, Plus, RefreshCw, X } from 'lucide-react'
import { formatUsdCents } from '@/lib/students/payment-agreement'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type {
  PaymentDraftBuiltView,
  PaymentDraftCalendarDay,
  PaymentDraftMonthCalendar,
} from '@/lib/students/payment-draft'
import { cn } from '@/lib/utils'

const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const

type CalendarDayTone = 'cancelled' | 'billed' | null

function dayTone(day: PaymentDraftCalendarDay, billedIds: ReadonlySet<string>): CalendarDayTone {
  if (!day.inMonth || day.marks.length === 0) return null
  if (day.marks.some((mark) => mark.status === 'cancelled')) return 'cancelled'
  if (day.marks.some((mark) => billedIds.has(mark.classId))) return 'billed'
  return null
}

function dayCellClass(tone: CalendarDayTone, inMonth: boolean): string {
  if (!inMonth) return 'bg-transparent text-muted-foreground/40'
  if (tone === 'cancelled') {
    return 'bg-red-500 text-white'
  }
  if (tone === 'billed') {
    return 'bg-green-500 text-white'
  }
  return 'bg-transparent text-muted-foreground'
}

function dayHasGift(day: PaymentDraftCalendarDay): boolean {
  return day.inMonth && day.marks.some((mark) => mark.isGift)
}

function DraftMonthCalendar({
  calendar,
  billedClassIds,
}: {
  calendar: PaymentDraftMonthCalendar
  billedClassIds: ReadonlySet<string>
}) {
  return (
    <Collapsible className="group overflow-hidden rounded-2xl border border-border/80 bg-background">
      <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-foreground/[0.03]">
        Calendar
        <ChevronDown
          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180"
          aria-hidden
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="grid grid-cols-7 border-t border-border/70 px-2 py-2">
          {WEEKDAY_LABELS.map((label, index) => (
            <div
              key={`${label}-${index}`}
              className="text-center text-[11px] font-medium text-muted-foreground"
            >
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5 p-2 pt-0">
          {calendar.weeks.flatMap((week) =>
            week.map((day) => (
              <div
                key={day.dateKey}
                className={cn(
                  'relative flex aspect-square items-center justify-center rounded-xl text-[12px] font-medium tabular-nums',
                  dayCellClass(dayTone(day, billedClassIds), day.inMonth),
                )}
              >
                {day.dayOfMonth}
                {dayHasGift(day) ? (
                  <Gift
                    className="absolute right-0.5 top-0.5 h-2.5 w-2.5"
                    strokeWidth={2.25}
                    aria-label="Gift class"
                  />
                ) : null}
              </div>
            )),
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

interface PaymentDraftSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  draft: PaymentDraftBuiltView
  monthCalendars: Record<string, PaymentDraftMonthCalendar>
  payCurrency: string
  profileComplete: boolean
  profileLoaded: boolean
  fxPreview: { rate: number; rateDate: string } | null
  fxError: string
  fxBusy: boolean
  draftPayPreview: { fen: number; label: string } | null
  canSendDraft: boolean
  sendBusy: boolean
  onDiscard: () => void
  onSetClassWaived: (classId: string, waived: boolean) => void
  onRefreshFx: () => void
  onSend: () => void
}

export function PaymentDraftSheet({
  open,
  onOpenChange,
  draft,
  monthCalendars,
  payCurrency,
  profileComplete,
  profileLoaded,
  fxPreview,
  fxError,
  fxBusy,
  draftPayPreview,
  canSendDraft,
  sendBusy,
  onDiscard,
  onSetClassWaived,
  onRefreshFx,
  onSend,
}: PaymentDraftSheetProps) {
  const payCode = payCurrency === 'RMB' ? 'CNY' : payCurrency

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-hidden bg-[var(--surface-2)] p-0 sm:max-w-md"
      >
        <SheetHeader className="shrink-0 border-b border-border/70 px-5 py-5 pr-12 text-left">
          <div className="flex items-center gap-2">
            <SheetTitle className="text-2xl font-semibold tracking-tight text-foreground">
              {draft.title}
            </SheetTitle>
            <Tooltip delayDuration={400}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  tabIndex={-1}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
                  aria-label="About this draft"
                >
                  <CircleHelp className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-[16rem]">
                Still a draft. Does not settle any class. Rate stays live until you issue.
              </TooltipContent>
            </Tooltip>
          </div>
          <SheetDescription className="sr-only">
            Draft for {draft.title}. Still a draft, does not settle any class, rate stays live.
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <ul className="space-y-3">
            {draft.months.map((month) => (
              <li
                key={month.monthKey}
                className="rounded-xl border border-border bg-foreground/[0.02] px-3.5 py-3"
              >
                {monthCalendars[month.monthKey] ? (
                  <div className="mb-3">
                    <DraftMonthCalendar
                      calendar={monthCalendars[month.monthKey]!}
                      billedClassIds={
                        new Set(
                          month.classes
                            .filter((row) => !row.waived)
                            .map((row) => row.classId),
                        )
                      }
                    />
                  </div>
                ) : null}

                <div className="min-w-0">
                  <ul className="space-y-0.5">
                    {month.amountLines.map((line) => (
                      <li
                        key={`${month.monthKey}-${line.durationMinutes}`}
                        className="text-[13px] tabular-nums text-foreground"
                      >
                        {line.label}
                      </li>
                    ))}
                    {month.amountLines.length === 0 ? (
                      <li className="text-[13px] text-muted-foreground">All classes taken off</li>
                    ) : null}
                  </ul>
                </div>

                <ul className="mt-2 space-y-1.5 border-t border-border/60 pt-2">
                  {month.classes.map((row) => (
                    <li
                      key={row.classId}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px]',
                        row.waived && 'opacity-60',
                      )}
                    >
                      <span className="min-w-0 text-foreground">
                        {row.isGift ? (
                          <Gift
                            className="mr-1 inline h-3.5 w-3.5 align-text-bottom text-muted-foreground"
                            strokeWidth={1.75}
                            aria-label="Gift"
                          />
                        ) : null}
                        {row.whenLabel}
                        <span className="text-muted-foreground"> · {row.durationMinutes} min</span>
                        {row.isGift ? (
                          <span className="ml-1.5 text-muted-foreground">· $0.00</span>
                        ) : typeof row.chargeUsdCents === 'number' && row.chargeUsdCents > 0 ? (
                          <span className="ml-1.5 text-muted-foreground">
                            · ${formatUsdCents(row.chargeUsdCents)}
                          </span>
                        ) : null}
                        {row.demo ? (
                          <Badge variant="secondary" className="ml-1.5 align-middle">
                            Demo
                          </Badge>
                        ) : null}
                        {row.role === 'no_show' ? (
                          <Badge variant="warning" className="ml-1.5 align-middle">
                            No-show
                          </Badge>
                        ) : null}
                        {row.waived ? (
                          <span className="ml-1.5 text-muted-foreground">· off</span>
                        ) : null}
                      </span>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={row.waived ? 'Put class back on draft' : 'Remove class from draft'}
                        title={row.waived ? 'Put back' : 'Remove'}
                        onClick={() => onSetClassWaived(row.classId, !row.waived)}
                      >
                        {row.waived ? (
                          <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                        ) : (
                          <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                        )}
                      </Button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>

          <div className="space-y-2 rounded-xl border border-border bg-foreground/[0.03] px-3.5 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {draft.chargedClassCount} class
                {draft.chargedClassCount === 1 ? '' : 'es'} · USD
              </span>
              <span className="text-base font-semibold tabular-nums tracking-tight text-foreground">
                {draft.totalUsdLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border/60 pt-2">
              <span className="text-xs font-medium text-muted-foreground">
                {payCurrency} to pay
              </span>
              <span className="text-base font-semibold tabular-nums tracking-tight text-foreground">
                {fxBusy && !draftPayPreview
                  ? '…'
                  : draftPayPreview
                    ? draftPayPreview.label
                    : '—'}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 text-xs text-muted-foreground">
                {fxError ? (
                  <span className="text-destructive">{fxError}</span>
                ) : fxPreview ? (
                  <>
                    1 USD = {fxPreview.rate} {payCode} · {fxPreview.rateDate}
                  </>
                ) : fxBusy ? (
                  'Fetching live rate…'
                ) : (
                  'Live rate needed to issue.'
                )}
              </p>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                disabled={fxBusy}
                aria-label="Refresh exchange rate"
                title="Refresh rate"
                onClick={onRefreshFx}
              >
                <RefreshCw
                  className={cn('h-3.5 w-3.5', fxBusy && 'animate-spin')}
                  strokeWidth={1.75}
                  aria-hidden
                />
              </Button>
            </div>
            {profileLoaded && !profileComplete ? (
              <p className="text-xs text-[var(--status-warn)]">
                Add your name, email, signature, and Alipay QR in{' '}
                <Link href="/settings" className="font-semibold underline-offset-2 hover:underline">
                  Settings
                </Link>{' '}
                before you issue.
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border/70 px-5 py-4">
          <Button type="button" variant="ghost" className="flex-1" onClick={onDiscard}>
            Discard
          </Button>
          <Button type="button" className="flex-1" disabled={!canSendDraft} onClick={onSend}>
            <FileText className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
            {sendBusy ? 'Issuing…' : 'Issue invoice'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
