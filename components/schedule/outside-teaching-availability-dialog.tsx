'use client'

import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  scheduleDialogContentClass,
  scheduleDialogDescriptionClass,
  scheduleDialogOverlayClass,
  scheduleDialogTitleClass,
  scheduleGhostBtnClass,
} from '@/components/schedule/schedule-sheet-chrome'
import type { TeachingAvailabilityBlockReason } from '@/lib/schedule/teaching-availability'
import { cn } from '@/lib/utils'

interface OutsideTeachingAvailabilityDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  message: string
  blockReason?: TeachingAvailabilityBlockReason
  onConfirm: () => void
  confirmLabel?: string
}

export function OutsideTeachingAvailabilityDialog({
  open,
  onOpenChange,
  message,
  blockReason,
  onConfirm,
  confirmLabel = 'Schedule anyway',
}: OutsideTeachingAvailabilityDialogProps) {
  const detail =
    blockReason === 'day'
      ? 'This day is outside your teaching days.'
      : blockReason === 'hours'
        ? 'This time is outside your teaching hours.'
        : message

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName={scheduleDialogOverlayClass}
        className={cn(
          scheduleDialogContentClass,
          'border-[color:color-mix(in_oklab,var(--status-warn)_42%,var(--border))]',
        )}
      >
        <DialogHeader>
          <DialogTitle className={scheduleDialogTitleClass}>Make an exception?</DialogTitle>
          <DialogDescription className={scheduleDialogDescriptionClass}>
            Your teaching days and hours stay the same.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-2.5 rounded-lg border border-[color:color-mix(in_oklab,var(--status-warn)_32%,transparent)] bg-[color:color-mix(in_oklab,var(--status-warn)_10%,transparent)] px-3 py-2.5 text-[13px] text-foreground">
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-warn)]"
            strokeWidth={2}
            aria-hidden
          />
          <div className="min-w-0 space-y-1">
            <p className="font-semibold tracking-tight">{detail}</p>
            <p className="text-[12px] text-muted-foreground">
              Schedule this class anyway as a one-time exception.
            </p>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-stretch">
          <Button
            type="button"
            className="h-9 rounded-md bg-[var(--status-warn)] px-3.5 text-[13px] font-semibold tracking-tight text-white shadow-none hover:bg-[color:color-mix(in_oklab,var(--status-warn)_88%,black)]"
            onClick={() => {
              onConfirm()
            }}
          >
            {confirmLabel}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className={scheduleGhostBtnClass}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
