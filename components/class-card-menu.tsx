'use client'

import { MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { teacherGhostBtnClass } from '@/components/teacher-chrome'
import { cn } from '@/lib/utils'

export type ClassCardMenuItem = {
  id: string
  label: string
  onSelect: () => void
  destructive?: boolean
  disabled?: boolean
}

/**
 * The "..." menu on a class card. Less common commands live here; add a new
 * command by adding one item. The caller decides which items exist and what they do.
 */
export function ClassCardMenu({
  items,
  label = 'More class actions',
  className,
}: {
  items: readonly ClassCardMenuItem[]
  label?: string
  className?: string
}) {
  if (items.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={label}
          title={label}
          className={cn(teacherGhostBtnClass, 'w-9 px-0', className)}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        {items.map((item) => (
          <DropdownMenuItem
            key={item.id}
            variant={item.destructive ? 'destructive' : 'default'}
            disabled={item.disabled}
            onSelect={() => item.onSelect()}
          >
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
