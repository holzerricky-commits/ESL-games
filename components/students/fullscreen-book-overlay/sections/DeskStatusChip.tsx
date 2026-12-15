'use client'

import { Loader2 } from 'lucide-react'
import {
  teacherStatusChipClass,
  teacherStatusChipToneClass,
  type TeacherStatusChipTone,
} from '@/components/teacher-chrome'
import { cn } from '@/lib/utils'

export type DeskStepStatus = 'todo' | 'running' | 'done' | 'attention'

const TONE: Record<DeskStepStatus, TeacherStatusChipTone> = {
  todo: 'quiet',
  running: 'info',
  done: 'ok',
  attention: 'warn',
}

export interface DeskStatusChipProps {
  status: DeskStepStatus
  label: string
  className?: string
}

/** One status pill for every desk step and detail view. */
export function DeskStatusChip({ status, label, className }: DeskStatusChipProps) {
  return (
    <span className={cn(teacherStatusChipClass, teacherStatusChipToneClass[TONE[status]], className)}>
      {status === 'running' ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : null}
      {label}
    </span>
  )
}
