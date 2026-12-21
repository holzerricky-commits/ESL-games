'use client'

import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

/**
 * Layout primitives shared by every Settings tab.
 * A tab is one flat list of divided rows. Each row has a fixed label column on the left and
 * a control column that always starts at the same x, so a control sits next to its label.
 */

/** Hairline-divided list of rows. */
export function SettingsRows({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('divide-y divide-[var(--border)]', className)}>{children}</div>
}

type SettingsRowProps = {
  label: ReactNode
  description?: ReactNode
  /** Small extra under the description (a link, or a preview switch). */
  labelExtra?: ReactNode
  /**
   * Id of the control this row labels. When set the whole row is a `<label>`, so clicking
   * the text toggles a switch. Leave unset for rows that hold buttons or inputs of their own.
   */
  htmlFor?: string
  /** Not wired yet: dims the row and shows a "Coming soon" badge. */
  comingSoon?: boolean
  /** The control(s), shown in the control column. */
  children?: ReactNode
  className?: string
}

/** A setting: label + helper text on the left, its control in the aligned column on the right. */
export function SettingsRow({
  label,
  description,
  labelExtra,
  htmlFor,
  comingSoon = false,
  children,
  className,
}: SettingsRowProps) {
  const Root = htmlFor ? 'label' : 'div'
  return (
    <Root
      {...(htmlFor ? { htmlFor } : {})}
      className={cn(
        'grid gap-x-10 gap-y-3 py-6 md:grid-cols-[14rem_minmax(0,1fr)]',
        htmlFor && !comingSoon && 'cursor-pointer',
        comingSoon && 'cursor-not-allowed',
        className,
      )}
    >
      <div className={cn('min-w-0', comingSoon && 'opacity-60')}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold leading-snug text-foreground">{label}</span>
          {comingSoon ? (
            <Badge variant="secondary" className="px-1.5 py-0 text-[11px] font-medium">
              Coming soon
            </Badge>
          ) : null}
        </div>
        {description ? (
          <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{description}</p>
        ) : null}
        {labelExtra ? <div className="mt-3">{labelExtra}</div> : null}
      </div>
      {children != null ? (
        <div className={cn('flex min-w-0 flex-wrap items-center gap-3 self-start', comingSoon && 'opacity-60')}>
          {children}
        </div>
      ) : null}
    </Root>
  )
}

/** Wrapping group for tiles. Tiles keep a fixed width and do not stretch. */
export function SettingsTileGroup({
  children,
  label,
  className,
}: {
  children: ReactNode
  /** Accessible name of the radio group. */
  label: string
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex flex-wrap items-start gap-4', className)}>
      {children}
    </div>
  )
}

/**
 * Selectable tile (radio): a bordered preview with the label and description underneath.
 * Selected = indigo border and a check badge on the top-right corner.
 */
export function SettingsOptionTile({
  selected,
  onSelect,
  label,
  description,
  isDefault = false,
  widthClassName = 'w-[9.5rem]',
  children,
}: {
  selected: boolean
  onSelect: () => void
  label: string
  description: string
  isDefault?: boolean
  widthClassName?: string
  /** The preview shown inside the bordered box. */
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'group shrink-0 rounded-lg text-left focus-visible:outline-none',
        widthClassName,
      )}
    >
      <span className="relative block">
        <span
          className={cn(
            'block overflow-hidden rounded-lg border bg-[var(--surface-3)] transition-colors',
            selected
              ? 'border-indigo-500 ring-1 ring-indigo-500'
              : 'border-border group-hover:border-foreground/30',
            'group-focus-visible:ring-2 group-focus-visible:ring-indigo-400',
          )}
        >
          {children}
        </span>
        {selected ? (
          <span
            className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-indigo-500 text-white"
            aria-hidden
          >
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
        ) : null}
      </span>
      <span className="mt-2.5 block text-[13px] font-semibold leading-snug text-foreground">
        {label}
        {isDefault ? (
          <span className="ml-2 text-xs font-normal text-muted-foreground">Default</span>
        ) : null}
      </span>
      <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{description}</span>
    </button>
  )
}

/** Read-only value shown in the control column. */
export function SettingsValue({ children }: { children: ReactNode }) {
  return <span className="text-sm text-foreground">{children}</span>
}

/** Shared look for text inputs and selects in the control column. */
export const SETTINGS_FIELD_CLASS =
  'h-10 w-80 max-w-full rounded-lg border border-input bg-background px-3.5 text-sm text-foreground shadow-xs outline-none transition-[box-shadow,border-color] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60'
