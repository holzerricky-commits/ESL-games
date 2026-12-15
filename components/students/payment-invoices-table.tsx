'use client'

import type { ReactNode } from 'react'
import { Copy, Download, ImageIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  filterPaymentInvoiceTableRows,
  paymentInvoiceTableEmptyMessage,
  type PaymentInvoiceTableFilter,
  type PaymentInvoiceTableRow,
} from '@/lib/students/payment-invoice-table'
import type { StudentPaymentInvoiceView } from '@/lib/students/types'
import { cn } from '@/lib/utils'

const FILTERS: Array<{ value: PaymentInvoiceTableFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'draft', label: 'Draft' },
  { value: 'paid', label: 'Paid' },
]

const fieldClass =
  'w-full rounded-xl border border-border bg-[var(--surface-3)] px-3 py-2 text-sm tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/25 disabled:opacity-60'

function statusBadgeVariant(
  status: PaymentInvoiceTableRow['status'],
): 'success' | 'outline' | 'warning' | 'info' | 'destructive' {
  if (status === 'draft') return 'info'
  if (status === 'paid') return 'success'
  if (status === 'void') return 'destructive'
  return 'warning'
}

interface PaymentInvoicesTableProps {
  rows: PaymentInvoiceTableRow[]
  filter: PaymentInvoiceTableFilter
  onFilterChange: (filter: PaymentInvoiceTableFilter) => void
  paidForNumber: string | null
  paidDateText: string
  paidAmountText: string
  onPaidDateChange: (value: string) => void
  onPaidAmountChange: (value: string) => void
  onOpenDraft: () => void
  onPreview: (invoice: StudentPaymentInvoiceView) => void
  onDownload: (invoice: StudentPaymentInvoiceView, format: 'pdf' | 'png') => void
  onCopyMessage: (message: string) => void
  onOpenMarkPaid: (invoice: StudentPaymentInvoiceView) => void
  onCommitMarkPaid: () => void
  onCancelMarkPaid: () => void
  onDelete: (invoiceNumber: string) => void
  /** Create / Agreement controls, sitting on the filter row. */
  toolbar?: ReactNode
}

export function PaymentInvoicesTable({
  rows,
  filter,
  onFilterChange,
  paidForNumber,
  paidDateText,
  paidAmountText,
  onPaidDateChange,
  onPaidAmountChange,
  onOpenDraft,
  onPreview,
  onDownload,
  onCopyMessage,
  onOpenMarkPaid,
  onCommitMarkPaid,
  onCancelMarkPaid,
  onDelete,
  toolbar,
}: PaymentInvoicesTableProps) {
  const visible = filterPaymentInvoiceTableRows(rows, filter)
  const emptyMessage = paymentInvoiceTableEmptyMessage(filter, rows.length)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-border">
        <div role="tablist" aria-label="Filter invoices" className="flex items-center gap-4">
          {FILTERS.map((chip) => {
            const active = filter === chip.value
            return (
              <button
                key={chip.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange(chip.value)}
                className={cn(
                  '-mb-px border-b-2 pb-2 text-[13px] font-medium transition-colors',
                  active
                    ? 'border-foreground text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {chip.label}
              </button>
            )
          })}
        </div>
        {toolbar ? <div className="flex flex-wrap items-center gap-2 pb-2">{toolbar}</div> : null}
      </div>

      {visible.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">{emptyMessage}</p>
      ) : (
        <>
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Status</TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Badge variant={statusBadgeVariant(row.status)}>{row.statusLabel}</Badge>
                    </TableCell>
                    <TableCell className="font-medium tabular-nums">{row.invoiceLabel}</TableCell>
                    <TableCell>{row.periodLabel}</TableCell>
                    <TableCell className="tabular-nums">{row.amountLabel}</TableCell>
                    <TableCell className="text-right">
                      <RowActions
                        row={row}
                        paidForNumber={paidForNumber}
                        paidDateText={paidDateText}
                        paidAmountText={paidAmountText}
                        onPaidDateChange={onPaidDateChange}
                        onPaidAmountChange={onPaidAmountChange}
                        onOpenDraft={onOpenDraft}
                        onPreview={onPreview}
                        onDownload={onDownload}
                        onCopyMessage={onCopyMessage}
                        onOpenMarkPaid={onOpenMarkPaid}
                        onCommitMarkPaid={onCommitMarkPaid}
                        onCancelMarkPaid={onCancelMarkPaid}
                        onDelete={onDelete}
                        dense
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="space-y-3 md:hidden">
            {visible.map((row) => (
              <li
                key={row.id}
                className="rounded-xl border border-border bg-foreground/[0.02] px-3.5 py-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusBadgeVariant(row.status)}>{row.statusLabel}</Badge>
                      <span className="text-[13px] font-semibold tabular-nums text-foreground">
                        {row.invoiceLabel}
                      </span>
                    </div>
                    <p className="text-[13px] text-foreground">{row.periodLabel}</p>
                    <p className="text-xs tabular-nums text-muted-foreground">{row.amountLabel}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <RowActions
                    row={row}
                    paidForNumber={paidForNumber}
                    paidDateText={paidDateText}
                    paidAmountText={paidAmountText}
                    onPaidDateChange={onPaidDateChange}
                    onPaidAmountChange={onPaidAmountChange}
                    onOpenDraft={onOpenDraft}
                    onPreview={onPreview}
                    onDownload={onDownload}
                    onCopyMessage={onCopyMessage}
                    onOpenMarkPaid={onOpenMarkPaid}
                    onCommitMarkPaid={onCommitMarkPaid}
                    onCancelMarkPaid={onCancelMarkPaid}
                    onDelete={onDelete}
                  />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function RowActions({
  row,
  paidForNumber,
  paidDateText,
  paidAmountText,
  onPaidDateChange,
  onPaidAmountChange,
  onOpenDraft,
  onPreview,
  onDownload,
  onCopyMessage,
  onOpenMarkPaid,
  onCommitMarkPaid,
  onCancelMarkPaid,
  onDelete,
  dense = false,
}: {
  row: PaymentInvoiceTableRow
  paidForNumber: string | null
  paidDateText: string
  paidAmountText: string
  onPaidDateChange: (value: string) => void
  onPaidAmountChange: (value: string) => void
  onOpenDraft: () => void
  onPreview: (invoice: StudentPaymentInvoiceView) => void
  onDownload: (invoice: StudentPaymentInvoiceView, format: 'pdf' | 'png') => void
  onCopyMessage: (message: string) => void
  onOpenMarkPaid: (invoice: StudentPaymentInvoiceView) => void
  onCommitMarkPaid: () => void
  onCancelMarkPaid: () => void
  onDelete: (invoiceNumber: string) => void
  dense?: boolean
}) {
  if (row.kind === 'draft') {
    return (
      <div className={cn('flex flex-wrap gap-2', dense && 'justify-end')}>
        <Button type="button" size="sm" onClick={onOpenDraft}>
          Edit
        </Button>
      </div>
    )
  }

  const invoice = row.invoice
  const markingPaid = paidForNumber === invoice.number

  return (
    <div className={cn('space-y-2', dense && 'flex flex-col items-end')}>
      <div className={cn('flex flex-wrap gap-2', dense && 'justify-end')}>
        <Button type="button" size="sm" variant="outline" onClick={() => onPreview(invoice)}>
          <ImageIcon className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          Preview
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void onDownload(invoice, 'png')}
        >
          <Download className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          PNG
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void onDownload(invoice, 'pdf')}
        >
          <Download className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          PDF
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => void onCopyMessage(invoice.pasteMessage)}
        >
          <Copy className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          Copy
        </Button>
        {invoice.status === 'sent' ? (
          <Button type="button" size="sm" onClick={() => onOpenMarkPaid(invoice)}>
            Mark paid
          </Button>
        ) : null}
        {invoice.status === 'sent' || invoice.status === 'void' ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => onDelete(invoice.number)}>
            Delete
          </Button>
        ) : null}
      </div>

      {markingPaid ? (
        <div className="w-full max-w-md space-y-2 rounded-lg border border-border bg-background px-3 py-3 text-left">
          <p className="text-xs font-medium text-foreground">Record payment</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">Paid date</span>
              <input
                type="date"
                className={cn(fieldClass, 'max-w-[11rem]')}
                value={paidDateText}
                onChange={(event) => onPaidDateChange(event.target.value)}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">
                Amount received ({invoice.payCurrency})
              </span>
              <input
                className={cn(fieldClass, 'max-w-[8rem]')}
                inputMode="decimal"
                value={paidAmountText}
                onChange={(event) => onPaidAmountChange(event.target.value)}
              />
            </label>
            <Button type="button" size="sm" onClick={onCommitMarkPaid}>
              Save paid
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onCancelMarkPaid}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
