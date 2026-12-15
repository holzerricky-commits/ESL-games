'use client'

import { Copy, Download, Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { StudentPaymentInvoiceView } from '@/lib/students/types'
import { cn } from '@/lib/utils'

function statusBadgeVariant(
  status: StudentPaymentInvoiceView['status'],
): 'secondary' | 'outline' | 'warning' {
  if (status === 'paid') return 'secondary'
  if (status === 'void') return 'outline'
  return 'warning'
}

function statusLabel(status: StudentPaymentInvoiceView['status']): string {
  if (status === 'sent') return 'Unpaid'
  if (status === 'paid') return 'Paid'
  return 'Void'
}

interface PaymentInvoicePreviewDialogProps {
  invoice: StudentPaymentInvoiceView | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Object URL for the phone PNG, when ready. */
  imageUrl: string | null
  imageLoading: boolean
  imageError: string | null
  onRetryImage: () => void
  onDownloadImage: () => void
  onDownloadPdf: () => void
  onCopyMessage: () => void
}

export function PaymentInvoicePreviewDialog({
  invoice,
  open,
  onOpenChange,
  imageUrl,
  imageLoading,
  imageError,
  onRetryImage,
  onDownloadImage,
  onDownloadPdf,
  onCopyMessage,
}: PaymentInvoicePreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'flex max-h-[min(92vh,920px)] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md',
        )}
        overlayClassName="bg-black/60 backdrop-blur-[2px]"
      >
        {invoice ? (
          <>
            <DialogHeader className="gap-1.5 border-b border-border/70 px-5 py-4 pr-12 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-[15px] font-semibold tracking-tight">
                  {invoice.numberLabel} · {invoice.title}
                </DialogTitle>
                <Badge variant={statusBadgeVariant(invoice.status)}>
                  {statusLabel(invoice.status)}
                </Badge>
              </div>
              <DialogDescription className="text-xs leading-snug">
                {invoice.payCurrency} {invoice.totalPayLabel} · {invoice.coveredClassIds.length}{' '}
                class{invoice.coveredClassIds.length === 1 ? '' : 'es'} · what parents see in WeChat
              </DialogDescription>
            </DialogHeader>

            <div className="min-h-0 flex-1 overflow-y-auto bg-[color-mix(in_oklab,var(--surface-3)_70%,transparent)] px-5 py-5">
              <div className="mx-auto w-full max-w-[320px]">
                <div
                  className={cn(
                    'overflow-hidden rounded-[22px] border border-border/80 bg-white shadow-[0_18px_40px_-24px_rgba(15,23,42,0.55)]',
                    'ring-1 ring-black/5',
                  )}
                >
                  {imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- blob URL from local render
                    <img
                      src={imageUrl}
                      alt={`Invoice ${invoice.numberLabel} phone preview`}
                      className="block h-auto w-full"
                    />
                  ) : imageLoading ? (
                    <div className="flex aspect-[13/20] flex-col items-center justify-center gap-2 bg-[var(--surface-2)]">
                      <Loader2
                        className="h-6 w-6 animate-spin text-muted-foreground"
                        strokeWidth={1.75}
                        aria-hidden
                      />
                      <p className="text-xs text-muted-foreground">Building preview…</p>
                    </div>
                  ) : (
                    <div className="flex aspect-[13/20] flex-col items-center justify-center gap-3 bg-[var(--surface-2)] px-6 text-center">
                      <p className="text-sm text-muted-foreground">
                        {imageError ?? 'Preview unavailable.'}
                      </p>
                      <Button type="button" size="sm" variant="outline" onClick={onRetryImage}>
                        Try again
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <DialogFooter className="flex-col gap-2 border-t border-border/70 bg-background px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={onDownloadImage}>
                  <Download className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                  Download image
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={onDownloadPdf}>
                  <Download className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                  Download PDF
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={onCopyMessage}>
                  <Copy className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                  Copy message
                </Button>
              </div>
              <DialogClose asChild>
                <Button type="button" size="sm" variant="secondary">
                  Close
                </Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
