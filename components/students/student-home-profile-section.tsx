'use client'

import Link from 'next/link'
import { useEffect, useMemo, useReducer, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { BookLibraryPayload } from '@/lib/books/types'
import {
  ENGLISH_LEVELS,
  ENGLISH_LEVEL_INFO,
  LEARNING_PROFILE_LIMITS,
  addStudentFocusArea,
  addStudentObservation,
  listLearningProgramChoices,
  readLearningProfile,
  removeStudentFocusArea,
  removeStudentObservation,
  resolveLearningProgram,
  setStudentEnglishLevel,
  setStudentFocusAreaStatus,
  setStudentLearningProgram,
  updateStudentFocusArea,
  updateStudentObservation,
  type EnglishLevel,
  type LearningProfileResult,
} from '@/lib/students/learning-profile'
import { applyLearningProfileChange } from '@/lib/students/learning-profile-store'
import { STUDENT_LOCAL_DATA_CHANGED_EVENT } from '@/lib/students/selectors'
import type { StudentProfileView } from '@/lib/students/types'
import { getStudents } from '@/lib/storage'
import type { StudentRecord } from '@/lib/types'
import { cn } from '@/lib/utils'

interface StudentHomeProfileSectionProps {
  student: StudentProfileView
  studentId: string
  bookLibrary?: BookLibraryPayload | null
  libraryLoading?: boolean
  onDataUpdated?: () => void
}

const CARD = 'rounded-xl border border-[var(--border)] bg-[var(--card)] p-4'
const FIELD =
  'w-full rounded-xl border-0 bg-[var(--surface-3)] px-3 py-2 text-sm tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/25 disabled:opacity-60'

function shortDate(iso: string): string {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return ''
  return new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function Card({
  title,
  hint,
  aside,
  children,
  label,
}: {
  title: string
  hint?: string
  aside?: ReactNode
  children: ReactNode
  label: string
}) {
  return (
    <section aria-label={label} className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          {hint ? <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{hint}</p> : null}
        </div>
        {aside}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** One line of teacher text with edit, remove (asks once) and optional extra actions. */
function NoteRow({
  text,
  meta,
  onSave,
  onRemove,
  extra,
  noun,
  muted = false,
}: {
  text: string
  meta?: string
  onSave: (text: string) => boolean
  onRemove: () => void
  extra?: ReactNode
  noun: string
  muted?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(text)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    if (!editing) setDraft(text)
  }, [text, editing])

  function save() {
    if (onSave(draft)) setEditing(false)
  }

  if (editing) {
    return (
      <li className="flex flex-wrap items-center gap-2 rounded-lg bg-[var(--surface-2)] px-3 py-2">
        <Input
          autoFocus
          aria-label={`Edit ${noun}`}
          value={draft}
          maxLength={LEARNING_PROFILE_LIMITS.textMax}
          className="min-w-[12rem] flex-1"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              save()
            }
            if (event.key === 'Escape') {
              setEditing(false)
              setDraft(text)
            }
          }}
        />
        <Button type="button" size="sm" onClick={save}>
          Save
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setEditing(false)
            setDraft(text)
          }}
        >
          Cancel
        </Button>
      </li>
    )
  }

  return (
    <li className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded-lg bg-[var(--surface-2)] px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm text-foreground', muted && 'text-muted-foreground')}>{text}</p>
        {meta ? <p className="mt-0.5 text-xs text-muted-foreground">{meta}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {confirming ? (
          <>
            <span className="text-xs text-muted-foreground">Remove this {noun}?</span>
            <Button type="button" size="sm" variant="destructive" onClick={onRemove}>
              Remove
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>
              Keep
            </Button>
          </>
        ) : (
          <>
            {extra}
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-muted-foreground"
              onClick={() => setConfirming(true)}
            >
              Remove
            </Button>
          </>
        )}
      </div>
    </li>
  )
}

function AddNote({
  label,
  placeholder,
  disabled,
  disabledHint,
  onAdd,
}: {
  label: string
  placeholder: string
  disabled?: boolean
  disabledHint?: string
  onAdd: (text: string) => boolean
}) {
  const [value, setValue] = useState('')

  function submit() {
    if (!value.trim() || disabled) return
    if (onAdd(value)) setValue('')
  }

  return (
    <div className="mt-3 space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label={label}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          maxLength={LEARNING_PROFILE_LIMITS.textMax}
          className="min-w-[12rem] flex-1"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              submit()
            }
          }}
        />
        <Button type="button" size="sm" disabled={disabled || !value.trim()} onClick={submit}>
          Add
        </Button>
      </div>
      {disabled && disabledHint ? <p className="text-xs text-muted-foreground">{disabledHint}</p> : null}
    </div>
  )
}

export function StudentHomeProfileSection({
  student,
  studentId,
  bookLibrary = null,
  libraryLoading = false,
  onDataUpdated,
}: StudentHomeProfileSectionProps) {
  const [version, bump] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    const onChange = () => bump()
    window.addEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(STUDENT_LOCAL_DATA_CHANGED_EVENT, onChange)
  }, [])

  const record: StudentRecord | undefined = useMemo(
    () => getStudents().find((row) => row.id === studentId),
    // `version` and `student` change when anything saves; the record is read fresh each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [studentId, version, student],
  )

  const profile = useMemo(() => (record ? readLearningProfile(record) : null), [record])
  const books = bookLibrary?.books ?? null
  const program = useMemo(() => (record ? resolveLearningProgram(record, books) : null), [record, books])
  const choices = useMemo(() => (books ? listLearningProgramChoices(books) : []), [books])

  const [changingProgram, setChangingProgram] = useState(false)
  const [programDraft, setProgramDraft] = useState('')
  const [levelNote, setLevelNote] = useState('')

  const storedLevel = profile?.englishLevel
  useEffect(() => {
    setLevelNote(storedLevel?.note ?? '')
  }, [storedLevel?.note, storedLevel?.level])

  if (!record || !profile) {
    return <p className="text-sm text-muted-foreground">Student not found.</p>
  }

  /** Runs one change. Shows the reason when it is refused. Returns whether it saved. */
  function run(change: (current: StudentRecord, nowIso: string) => LearningProfileResult, saved?: string): boolean {
    const result = applyLearningProfileChange(studentId, change)
    if (!result.ok) {
      toast.error(result.error)
      return false
    }
    if (saved) toast.success(saved)
    bump()
    onDataUpdated?.()
    return true
  }

  const activeFocus = profile.focusAreas.filter((area) => area.status === 'active')
  const resolvedFocus = profile.focusAreas
    .filter((area) => area.status === 'resolved')
    .sort((a, b) => (b.resolvedAt ?? b.updatedAt).localeCompare(a.resolvedAt ?? a.updatedAt))
  const focusFull = activeFocus.length >= LEARNING_PROFILE_LIMITS.activeFocusMax

  const choiceKey = (c: { series: string; grade?: string }) => `${c.series}\u0000${c.grade ?? ''}`
  const programChoices = (() => {
    const list = [...choices]
    if (program && !list.some((c) => choiceKey(c) === choiceKey(program))) {
      list.unshift({ series: program.series, grade: program.grade, label: program.label, bookCount: 0 })
    }
    return list
  })()

  function saveProgramChoice() {
    const picked = programChoices.find((c) => choiceKey(c) === programDraft)
    if (!picked) return
    if (run((current, nowIso) => setStudentLearningProgram(current, picked, nowIso), 'Learning Program saved')) {
      setChangingProgram(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Card
          label="Learning Program"
          title="Learning Program"
          hint="The one main program this student follows. Books of the same series and grade belong to it."
          aside={
            !changingProgram ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setProgramDraft(program ? choiceKey(program) : (programChoices[0] ? choiceKey(programChoices[0]) : ''))
                  setChangingProgram(true)
                }}
                disabled={programChoices.length === 0}
              >
                {program ? 'Change' : 'Choose'}
              </Button>
            ) : null
          }
        >
          {changingProgram ? (
            <div className="space-y-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Program</span>
                <select
                  aria-label="Program"
                  className={FIELD}
                  value={programDraft}
                  onChange={(event) => setProgramDraft(event.target.value)}
                >
                  {programChoices.map((choice) => (
                    <option key={choiceKey(choice)} value={choiceKey(choice)}>
                      {choice.label} ({choice.bookCount} {choice.bookCount === 1 ? 'book' : 'books'})
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={saveProgramChoice}>
                  Save
                </Button>
                {record.learningProgram ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (run((current, nowIso) => setStudentLearningProgram(current, null, nowIso), 'Using assigned books')) {
                        setChangingProgram(false)
                      }
                    }}
                  >
                    Use assigned books
                  </Button>
                ) : null}
                <Button type="button" size="sm" variant="ghost" onClick={() => setChangingProgram(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : program ? (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium text-foreground">{program.label}</p>
                <p className="text-xs text-muted-foreground">
                  {program.source === 'chosen' ? 'Chosen by you' : 'From the books assigned to this student'}
                </p>
              </div>
              {libraryLoading && program.materials.length === 0 ? (
                <p className="text-sm text-muted-foreground">Loading books…</p>
              ) : program.materials.length === 0 ? (
                <p className="text-sm text-muted-foreground">No books in the library for this program yet.</p>
              ) : (
                <ul aria-label="Program materials" className="space-y-1.5">
                  {program.materials.map((material) => (
                    <li
                      key={material.bookId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--surface-2)] px-3 py-2"
                    >
                      <p className="min-w-0 text-sm text-foreground">
                        {material.role ? (
                          <span className="mr-2 text-xs font-medium text-muted-foreground">{material.role}</span>
                        ) : null}
                        {material.title}
                      </p>
                      <span className="text-xs text-muted-foreground">
                        {!material.assigned
                          ? 'Not assigned'
                          : material.status === 'paused'
                            ? 'Paused'
                            : material.status === 'finished'
                              ? 'Finished'
                              : 'Assigned'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {program.otherAssigned.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Also assigned, from another program: {program.otherAssigned.map((row) => row.title).join(', ')}
                </p>
              ) : null}
              <Link
                href={`/students/${studentId}?tab=curriculum`}
                className="inline-block text-sm font-medium text-[var(--brand-blue)] hover:underline"
              >
                Manage books
              </Link>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {libraryLoading ? (
                'Loading books…'
              ) : (
                <>
                  No program yet. Assign a book on{' '}
                  <Link
                    href={`/students/${studentId}?tab=curriculum`}
                    className="font-medium text-[var(--brand-blue)] hover:underline"
                  >
                    Books
                  </Link>
                  , or choose one.
                </>
              )}
            </p>
          )}
        </Card>

        <Card
          label="English level"
          title="English level"
          hint="Where they are now. Change it when it stops being true."
          aside={
            storedLevel ? (
              <span className="text-xs text-muted-foreground">Updated {shortDate(storedLevel.updatedAt)}</span>
            ) : null
          }
        >
          <div role="radiogroup" aria-label="English level" className="flex flex-wrap gap-2">
            {ENGLISH_LEVELS.map((level: EnglishLevel) => {
              const selected = storedLevel?.level === level
              return (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  title={ENGLISH_LEVEL_INFO[level].hint}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
                    selected
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-foreground hover:bg-[var(--surface-3)]',
                  )}
                  onClick={() =>
                    run((current, nowIso) =>
                      setStudentEnglishLevel(current, { level, note: levelNote }, nowIso),
                    )
                  }
                >
                  {ENGLISH_LEVEL_INFO[level].label}
                </button>
              )
            })}
          </div>
          {storedLevel ? (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-muted-foreground">{ENGLISH_LEVEL_INFO[storedLevel.level].hint}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  aria-label="Level note"
                  value={levelNote}
                  placeholder="Optional, e.g. reads at A2, speaks at A1"
                  maxLength={LEARNING_PROFILE_LIMITS.levelNoteMax}
                  className="min-w-[12rem] flex-1"
                  onChange={(event) => setLevelNote(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      run(
                        (current, nowIso) =>
                          setStudentEnglishLevel(current, { level: storedLevel.level, note: levelNote }, nowIso),
                        'Level note saved',
                      )
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={levelNote.trim() === (storedLevel.note ?? '')}
                  onClick={() =>
                    run(
                      (current, nowIso) =>
                        setStudentEnglishLevel(current, { level: storedLevel.level, note: levelNote }, nowIso),
                      'Level note saved',
                    )
                  }
                >
                  Save note
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground"
                  onClick={() =>
                    run((current, nowIso) => setStudentEnglishLevel(current, { level: null }, nowIso), 'Level cleared')
                  }
                >
                  Clear
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Not set.</p>
          )}
        </Card>
      </div>

      <div className="space-y-6">
        <Card
          label="Focus areas"
          title="Focus areas"
          hint="Specific things that deserve extra attention for now. Resolve them when they stop being a problem."
          aside={
            <span className="text-xs text-muted-foreground">
              {activeFocus.length} of {LEARNING_PROFILE_LIMITS.activeFocusMax} active
            </span>
          }
        >
          {activeFocus.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing needs special attention right now.</p>
          ) : (
            <ul aria-label="Active focus areas" className="space-y-1.5">
              {activeFocus.map((area) => (
                <NoteRow
                  key={area.id}
                  noun="focus area"
                  text={area.text}
                  meta={`Added ${shortDate(area.createdAt)}`}
                  onSave={(text) => run((current, nowIso) => updateStudentFocusArea(current, area.id, text, nowIso))}
                  onRemove={() => run((current, nowIso) => removeStudentFocusArea(current, area.id, nowIso))}
                  extra={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        run(
                          (current, nowIso) => setStudentFocusAreaStatus(current, area.id, 'resolved', nowIso),
                          'Marked resolved',
                        )
                      }
                    >
                      Resolved
                    </Button>
                  }
                />
              ))}
            </ul>
          )}
          <AddNote
            label="New focus area"
            placeholder="e.g. Answer comprehension questions in full sentences"
            disabled={focusFull}
            disabledHint="Resolve or remove one to add another."
            onAdd={(text) => run((current, nowIso) => addStudentFocusArea(current, text, nowIso))}
          />
          {resolvedFocus.length > 0 ? (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
                Resolved ({resolvedFocus.length})
              </summary>
              <ul aria-label="Resolved focus areas" className="mt-2 space-y-1.5">
                {resolvedFocus.map((area) => (
                  <NoteRow
                    key={area.id}
                    noun="focus area"
                    muted
                    text={area.text}
                    meta={`Resolved ${shortDate(area.resolvedAt ?? area.updatedAt)}`}
                    onSave={(text) =>
                      run((current, nowIso) => updateStudentFocusArea(current, area.id, text, nowIso))
                    }
                    onRemove={() => run((current, nowIso) => removeStudentFocusArea(current, area.id, nowIso))}
                    extra={
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          run((current, nowIso) => setStudentFocusAreaStatus(current, area.id, 'active', nowIso))
                        }
                      >
                        Reopen
                      </Button>
                    }
                  />
                ))}
              </ul>
            </details>
          ) : null}
        </Card>

        <Card
          label="Observations"
          title="Observations"
          hint="What you have noticed about this learner. Specific and lasting, not one-off mistakes."
          aside={
            <span className="text-xs text-muted-foreground">
              {profile.observations.length} of {LEARNING_PROFILE_LIMITS.observationsMax}
            </span>
          }
        >
          {profile.observations.length === 0 ? (
            <p className="text-sm text-muted-foreground">None yet.</p>
          ) : (
            <ul aria-label="Observations" className="space-y-1.5">
              {profile.observations.map((row) => (
                <NoteRow
                  key={row.id}
                  noun="observation"
                  text={row.text}
                  meta={`Added ${shortDate(row.createdAt)}`}
                  onSave={(text) => run((current, nowIso) => updateStudentObservation(current, row.id, text, nowIso))}
                  onRemove={() => run((current, nowIso) => removeStudentObservation(current, row.id, nowIso))}
                />
              ))}
            </ul>
          )}
          <AddNote
            label="New observation"
            placeholder="e.g. Reads fluently but struggles with unfamiliar vocabulary"
            disabled={profile.observations.length >= LEARNING_PROFILE_LIMITS.observationsMax}
            disabledHint="Remove one that no longer helps to add another."
            onAdd={(text) => run((current, nowIso) => addStudentObservation(current, text, nowIso))}
          />
        </Card>
      </div>
    </div>
  )
}
