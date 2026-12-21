'use client'

import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  HOMEWORK_POLICIES,
  type HomeworkPolicy,
  type HomeworkWrapDraft,
} from '@/lib/students/homework'

const POLICY_LABELS: Record<HomeworkPolicy, string> = {
  regular: 'Regular',
  optional: 'Optional',
  none: 'No homework',
}

function classChoices(policy: HomeworkPolicy): Array<{ value: HomeworkWrapDraft['choice']; label: string }> {
  if (policy === 'regular') {
    return [
      { value: 'assigned', label: 'Assign homework' },
      { value: 'none_explicit', label: 'No homework this time' },
    ]
  }
  if (policy === 'none') {
    return [
      { value: 'none_explicit', label: 'No homework' },
      { value: 'assigned', label: 'Assign anyway' },
    ]
  }
  return [
    { value: 'none_explicit', label: 'No homework' },
    { value: 'assigned', label: 'Assign homework' },
    { value: 'deferred', label: 'Decide later' },
  ]
}

export function ClassEndHomework({
  draft,
  disabled,
  onPolicyChange,
  onChoiceChange,
  onDescriptionChange,
}: {
  draft: HomeworkWrapDraft
  disabled: boolean
  onPolicyChange: (policy: HomeworkPolicy) => void
  onChoiceChange: (choice: HomeworkWrapDraft['choice']) => void
  onDescriptionChange: (description: string) => void
}) {
  const choices = classChoices(draft.policy)
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">Homework</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">For this student</span>
          <select
            aria-label="Homework for this student"
            className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground disabled:opacity-50"
            value={draft.policy}
            disabled={disabled}
            onChange={(event) => {
              const next = event.target.value
              if (next === 'regular' || next === 'optional' || next === 'none') onPolicyChange(next)
            }}
          >
            {HOMEWORK_POLICIES.map((policy) => (
              <option key={policy} value={policy}>
                {POLICY_LABELS[policy]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">This class</span>
          <select
            aria-label="Homework for this class"
            className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground disabled:opacity-50"
            value={draft.choice}
            disabled={disabled}
            onChange={(event) => {
              const next = event.target.value
              if (next === 'none_explicit' || next === 'assigned' || next === 'deferred') onChoiceChange(next)
            }}
          >
            {choices.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {draft.policy === 'none' && draft.choice === 'assigned' ? (
        <p className="text-xs text-muted-foreground">Exception for this student.</p>
      ) : null}
      {draft.choice === 'assigned' ? (
        <div className="space-y-1">
          <Label htmlFor="end-class-homework" className="text-xs text-muted-foreground">
            Assignment
          </Label>
          <Textarea
            id="end-class-homework"
            rows={2}
            className="resize-none text-sm"
            placeholder="What should they do?"
            value={draft.description}
            onChange={(event) => onDescriptionChange(event.target.value)}
            disabled={disabled}
          />
        </div>
      ) : null}
    </div>
  )
}
