/** Shared teacher-shell look — tight radius, ink chrome, solid status chips. */

export const teacherDialogOverlayClass =
  'bg-black/50'

export const teacherDialogContentClass =
  'rounded-lg border border-[var(--border)] bg-[var(--card)] p-5 shadow-none'

export const teacherDialogTitleClass = 'text-[17px] font-semibold tracking-tight'

export const teacherDialogDescriptionClass = 'text-[13px]'

export const teacherPrimaryBtnClass =
  'h-9 rounded-md px-3.5 text-[13px] font-semibold tracking-tight shadow-none'

/** Enter / continue a class. Same size as the other class actions. */
export const teacherEnterBtnClass =
  'h-9 rounded-md bg-[var(--brand-green)] px-3.5 text-[13px] font-semibold tracking-tight text-white shadow-none hover:bg-[var(--brand-green-bright)]'

export const teacherQuietBtnClass =
  'h-9 rounded-md border-0 bg-[var(--surface-3)] px-3.5 text-[13px] font-semibold tracking-tight text-foreground shadow-none hover:bg-[var(--surface-4)] hover:text-foreground'

export const teacherGhostBtnClass =
  'h-9 rounded-md px-3.5 text-[13px] font-semibold tracking-tight text-muted-foreground hover:bg-[var(--chrome-pill-hover)] hover:text-foreground'

export const teacherFieldClass =
  'w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]/25'

export const teacherMenuContentClass =
  'rounded-lg border border-[var(--border)] bg-[var(--card)] p-1.5 shadow-none'

export const teacherFocusRingClass =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]/35'

/** Solid status chips — color only when the state needs it. */
export const teacherStatusChipClass =
  'inline-flex h-5 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-semibold leading-none tracking-tight'

export const teacherStatusChipToneClass = {
  info: 'bg-[var(--status-info)] text-white',
  live: 'bg-[var(--status-live)] text-white',
  ok: 'bg-[var(--status-ok)] text-white',
  warn: 'bg-[var(--status-warn)] text-white',
  bad: 'bg-[var(--status-bad)] text-white',
  quiet: 'border border-[var(--line)] bg-[var(--paper)] text-[var(--mute)]',
} as const

export type TeacherStatusChipTone = keyof typeof teacherStatusChipToneClass
