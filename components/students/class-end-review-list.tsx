'use client'

import { Checkbox } from '@/components/ui/checkbox'
import {
  END_OF_CLASS_OUTCOME_LABELS,
  END_OF_CLASS_OUTCOME_STATUSES,
  isEndOfClassOutcomeStatus,
  type ClassEndReviewDraft,
  type EndOfClassOutcomeStatus,
} from '@/lib/students/class-end-review'

export function ClassEndReviewList({
  drafts,
  disabled,
  onStatusChange,
  onSkipDispositionChange,
  onCurriculumChange,
  onHomeworkCompletionChange,
}: {
  drafts: readonly ClassEndReviewDraft[]
  disabled: boolean
  onStatusChange: (id: string, status: EndOfClassOutcomeStatus) => void
  onSkipDispositionChange: (id: string, disposition: '' | 'permanent' | 'revisit_later') => void
  onCurriculumChange: (id: string, confirmed: boolean) => void
  onHomeworkCompletionChange: (id: string, completion: '' | 'completed' | 'not_completed') => void
}) {
  if (drafts.length === 0) return null

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">Today</p>
      <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {drafts.map((draft) => (
          <li key={draft.id} className="flex flex-col gap-2 rounded-md border border-border/70 px-3 py-2">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate text-sm text-foreground">{draft.label}</span>
                {draft.carriedOver && !draft.locked ? (
                  <span className="text-[11px] font-medium text-muted-foreground">Carried over</span>
                ) : null}
              </span>
              {draft.locked ? (
                <span className="shrink-0 text-xs text-muted-foreground">Carried over</span>
              ) : (
                <select
                  aria-label={`Outcome for ${draft.label}`}
                  className="h-8 max-w-[9.5rem] shrink-0 rounded-md border border-input bg-background px-2 text-sm text-foreground disabled:opacity-50"
                  value={draft.status}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = event.target.value
                    if (!isEndOfClassOutcomeStatus(next)) return
                    onStatusChange(draft.id, next)
                  }}
                >
                  {END_OF_CLASS_OUTCOME_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {END_OF_CLASS_OUTCOME_LABELS[status]}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {draft.status === 'skipped' && !draft.locked ? (
              <select
                aria-label={`Skip for ${draft.label}`}
                className="h-8 max-w-[16rem] rounded-md border border-input bg-background px-2 text-sm text-foreground disabled:opacity-50"
                value={draft.skipDisposition ?? ''}
                disabled={disabled}
                onChange={(event) => {
                  const next = event.target.value
                  if (next === 'permanent' || next === 'revisit_later' || next === '') {
                    onSkipDispositionChange(draft.id, next)
                  }
                }}
              >
                <option value="">Choose</option>
                <option value="revisit_later">Skip for now</option>
                <option value="permanent">Skip permanently</option>
              </select>
            ) : null}
            {draft.homeworkAssignmentId && draft.status === 'completed' && !draft.locked ? (
              <select
                aria-label={`Homework result for ${draft.label}`}
                className="h-8 max-w-[16rem] rounded-md border border-input bg-background px-2 text-sm text-foreground disabled:opacity-50"
                value={draft.homeworkCompletion ?? ''}
                disabled={disabled}
                onChange={(event) => {
                  const next = event.target.value
                  if (next === 'completed' || next === 'not_completed' || next === '') {
                    onHomeworkCompletionChange(draft.id, next)
                  }
                }}
              >
                <option value="">Choose</option>
                <option value="completed">Student did the homework</option>
                <option value="not_completed">Student didn't do the homework</option>
              </select>
            ) : null}
            {draft.curriculumEligible ? (
              <label
                htmlFor={`curriculum-${draft.id}`}
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <Checkbox
                  id={`curriculum-${draft.id}`}
                  aria-label={`Curriculum completed for ${draft.label}`}
                  checked={draft.alreadyConfirmed || draft.confirmCurriculum}
                  disabled={disabled || draft.alreadyConfirmed}
                  onCheckedChange={(checked) => onCurriculumChange(draft.id, checked === true)}
                />
                Curriculum completed
              </label>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
