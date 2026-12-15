import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold tracking-tight transition-colors [&>svg]:pointer-events-none [&>svg]:size-3 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-[var(--ink)] text-[var(--paper)] [a&]:hover:bg-[var(--ink)]/90',
        secondary:
          'border-[var(--line)] bg-[var(--paper)] text-[var(--mute)] [a&]:hover:bg-[var(--wash)]',
        destructive:
          'border-transparent bg-[var(--status-bad)] text-white [a&]:hover:bg-[var(--status-bad)]/90',
        success:
          'border-transparent bg-[var(--status-ok)] text-white [a&]:hover:bg-[var(--status-ok)]/90',
        warning:
          'border-transparent bg-[var(--status-warn)] text-white [a&]:hover:bg-[var(--status-warn)]/90',
        info:
          'border-transparent bg-[var(--status-info)] text-white [a&]:hover:bg-[var(--status-info)]/90',
        outline:
          'border-[var(--line)] bg-[var(--paper)] text-foreground [a&]:hover:bg-[var(--wash)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'span'

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
