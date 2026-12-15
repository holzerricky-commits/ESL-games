'use client'

import { cn } from '@/lib/utils'
import { formatUsdCents } from '@/lib/students/payment-agreement'
import { scheduleFieldClass } from '@/components/schedule/schedule-sheet-chrome'

export type ClassChargeMode = 'full' | 'free' | 'discount'

export type ClassChargeControlsProps = {
  mode: ClassChargeMode
  onModeChange: (mode: ClassChargeMode) => void
  discountText: string
  onDiscountTextChange: (value: string) => void
  /** Standing rate for the student, if any. */
  rateUsdCents?: number | null
  disabled?: boolean
  disabledReason?: string | null
  /** Compact label above the pills. */
  label?: string
  /** Which price options to show. Default: full, free, discount. */
  modes?: ReadonlyArray<ClassChargeMode>
  /** Label for the discount / custom amount field. */
  amountLabel?: string
}

export function classChargeCentsFromControls(
  mode: ClassChargeMode,
  discountText: string,
): { ok: true; chargeUsdCents: number | null } | { ok: false; error: string } {
  if (mode === 'full') return { ok: true, chargeUsdCents: null }
  if (mode === 'free') return { ok: true, chargeUsdCents: 0 }
  const trimmed = discountText.trim().replace(/^\$/, '').replace(/\s+/g, '')
  if (!trimmed) return { ok: false, error: 'Enter the discounted dollar amount.' }
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { ok: false, error: 'Use dollars and cents, like 5.00.' }
  }
  const [whole, frac = ''] = trimmed.split('.')
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents < 1) {
    return { ok: false, error: 'A discount must be at least $0.01.' }
  }
  return { ok: true, chargeUsdCents: cents }
}

export function classChargeModeFromCents(chargeUsdCents: number | null | undefined): ClassChargeMode {
  if (chargeUsdCents === 0) return 'free'
  if (typeof chargeUsdCents === 'number' && chargeUsdCents > 0) return 'discount'
  return 'full'
}

export function discountTextFromCents(chargeUsdCents: number | null | undefined): string {
  if (typeof chargeUsdCents === 'number' && chargeUsdCents > 0) {
    return formatUsdCents(chargeUsdCents)
  }
  return ''
}

const MODE_LABELS: Record<ClassChargeMode, string> = {
  full: 'Full price',
  free: 'Free',
  discount: 'Discount',
}

export function ClassChargeControls({
  mode,
  onModeChange,
  discountText,
  onDiscountTextChange,
  rateUsdCents = null,
  disabled = false,
  disabledReason = null,
  label = 'Price',
  modes = ['full', 'free', 'discount'],
  amountLabel = 'Charge (USD)',
}: ClassChargeControlsProps) {
  const rateHint =
    typeof rateUsdCents === 'number' && rateUsdCents > 0
      ? `Normal rate $${formatUsdCents(rateUsdCents)}`
      : null
  const visibleModes = modes.length > 0 ? modes : (['full', 'free', 'discount'] as const)

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[12px] font-medium text-muted-foreground">{label}</p>
        {rateHint ? <p className="text-[11px] text-muted-foreground">{rateHint}</p> : null}
      </div>
      {disabled && disabledReason ? (
        <p className="text-[13px] text-muted-foreground">{disabledReason}</p>
      ) : null}
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {visibleModes.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            data-active={mode === value}
            disabled={disabled}
            className={cn(
              'chrome-nav-pill flex-1 justify-center px-2.5 py-2 text-[13px]',
              disabled && 'opacity-50',
            )}
            onClick={() => onModeChange(value)}
          >
            {value === 'discount' && !visibleModes.includes('full') ? 'Paid' : MODE_LABELS[value]}
          </button>
        ))}
      </div>
      {mode === 'discount' && !disabled ? (
        <label className="block space-y-1">
          <span className="text-[12px] font-medium text-muted-foreground">{amountLabel}</span>
          <input
            type="text"
            inputMode="decimal"
            className={scheduleFieldClass}
            placeholder="5.00"
            value={discountText}
            onChange={(event) => onDiscountTextChange(event.target.value)}
            disabled={disabled}
          />
        </label>
      ) : null}
    </div>
  )
}
