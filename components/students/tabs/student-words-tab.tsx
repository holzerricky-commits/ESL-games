'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  EMPTY_LESSON_VAULT_CARDS,
  getLessonVaultCardsForStudent,
  hydrateLessonVaultFromDisk,
  saveLessonVaultReviewStatuses,
  subscribeLessonVault,
} from '@/lib/lesson-vault/disk-client'
import type { LessonVaultReviewStatus } from '@/lib/lesson-vault/types'
import { getStudents } from '@/lib/storage'
import {
  buildLearningVaultView,
  learningMoveStatus,
  learningStatusLabel,
  type LearningVaultRow,
} from '@/lib/students/learning-vault-view'
import {
  applyPlannedVocabularyToNextClass,
  getStudentProfileView,
  removeStudentWordReviewEntry,
  STUDENT_LOCAL_DATA_CHANGED_EVENT,
  upsertStudentWordReviewEntry,
} from '@/lib/students/selectors'
import {
  sanitizeWordReviewEntries,
  sanitizeWordReviewHidden,
} from '@/lib/students/student-word-review'
import type { StudentProfileView } from '@/lib/students/types'
import type { StudentWordReviewEntry, StudentWordReviewStrength } from '@/lib/types'

interface StudentWordsTabProps {
  student: StudentProfileView
  studentId: string
  onDataUpdated?: () => void
}

function VaultWordSection({
  title,
  emptyLabel,
  rows,
  onMove,
  onHide,
  busy,
}: {
  title: string
  emptyLabel: string
  rows: LearningVaultRow[]
  onMove: (row: LearningVaultRow) => void
  onHide: (row: LearningVaultRow) => void
  busy: boolean
}) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <h3 className="text-sm font-semibold text-foreground">
        {title}
        {rows.length > 0 ? (
          <span className="ml-2 font-normal text-muted-foreground">({rows.length})</span>
        ) : null}
      </h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{emptyLabel}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((row) => (
            <li
              key={row.wordKey}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--surface-2)] px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-3">
                {row.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- vault pictures are mixed local/remote URLs
                  <img
                    src={row.imageUrl}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-md object-cover"
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{row.word}</p>
                  {row.lessonTitles.length > 0 ? (
                    <p className="truncate text-[11px] text-muted-foreground">
                      {row.lessonTitles.join(' · ')}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onMove(row)}>
                  Move
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => onHide(row)}>
                  Hide
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AddedByYouSection({
  rows,
  onMove,
  onRemove,
  busy,
}: {
  rows: StudentWordReviewEntry[]
  onMove: (word: string, strength: StudentWordReviewStrength) => void
  onRemove: (word: string) => void
  busy: boolean
}) {
  if (rows.length === 0) return null
  return (
    <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--card)] p-4">
      <h3 className="text-sm font-semibold text-foreground">Added by you</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        Typed words with no lesson vault card yet. Prefer saving from the book when you can.
      </p>
      <ul className="mt-3 space-y-2">
        {rows.map((row) => (
          <li
            key={row.word}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--surface-2)] px-3 py-2"
          >
            <div className="min-w-0">
              <p className="font-medium text-foreground">{row.word}</p>
              <p className="text-[11px] text-muted-foreground">
                {row.strength === 'strong' ? 'Going well' : 'Needs practice'}
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  onMove(row.word, row.strength === 'strong' ? 'needs_practice' : 'strong')
                }
              >
                Move
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => onRemove(row.word)}>
                Hide
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function StudentWordsTab({ student, studentId, onDataUpdated }: StudentWordsTabProps) {
  const [newWord, setNewWord] = useState('')
  const [newStrength, setNewStrength] = useState<StudentWordReviewStrength>('needs_practice')
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    void hydrateLessonVaultFromDisk()
  }, [])

  const vaultCards = useSyncExternalStore(
    subscribeLessonVault,
    () => getLessonVaultCardsForStudent(studentId),
    () => EMPTY_LESSON_VAULT_CARDS,
  )

  const liveStudent = useMemo(
    () => getStudentProfileView(studentId) ?? student,
    [student, studentId, version],
  )

  const view = useMemo(() => {
    const record = getStudents().find((row) => row.id === studentId)
    return buildLearningVaultView({
      cards: vaultCards,
      hidden: sanitizeWordReviewHidden(record?.wordReviewHidden),
      manualEntries: sanitizeWordReviewEntries(record?.wordReviewEntries),
    })
  }, [studentId, vaultCards, version])

  function refresh() {
    setVersion((v) => v + 1)
    onDataUpdated?.()
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STUDENT_LOCAL_DATA_CHANGED_EVENT, { detail: { studentId } }))
    }
  }

  function handleAddWord() {
    setBusy(true)
    const result = upsertStudentWordReviewEntry(studentId, newWord, newStrength)
    setBusy(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setNewWord('')
    toast.success('Word saved.')
    refresh()
  }

  async function handleVaultMove(row: LearningVaultRow) {
    const next = learningMoveStatus(row.status)
    setBusy(true)
    await hydrateLessonVaultFromDisk()
    const ok = saveLessonVaultReviewStatuses(
      studentId,
      row.cardIds.map((cardId) => ({ cardId, status: next })),
    )
    setBusy(false)
    if (!ok) {
      toast.error('Could not update that word.')
      return
    }
    toast.success(`Moved to ${learningStatusLabel(next)}.`)
    refresh()
  }

  function handleVaultHide(row: LearningVaultRow) {
    setBusy(true)
    const result = removeStudentWordReviewEntry(studentId, row.wordKey)
    setBusy(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Hidden from Learning. Still in the lesson vault.')
    refresh()
  }

  function handleManualMove(word: string, strength: StudentWordReviewStrength) {
    setBusy(true)
    const result = upsertStudentWordReviewEntry(studentId, word, strength)
    setBusy(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    refresh()
  }

  function handleManualHide(word: string) {
    setBusy(true)
    const result = removeStudentWordReviewEntry(studentId, word)
    setBusy(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    refresh()
  }

  function handleApplyToNextClass() {
    setBusy(true)
    const result = applyPlannedVocabularyToNextClass(studentId, view.practiceWords)
    setBusy(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(`Set ${result.wordCount} target word${result.wordCount === 1 ? '' : 's'} on the next class.`)
    refresh()
  }

  const statusSections: Array<{
    status: LessonVaultReviewStatus
    rows: LearningVaultRow[]
    emptyLabel: string
  }> = [
    { status: 'unchecked', rows: view.unchecked, emptyLabel: 'No unchecked vault words.' },
    { status: 'practising', rows: view.practising, emptyLabel: 'No words practising.' },
    { status: 'learned', rows: view.learned, emptyLabel: 'No learned words yet.' },
    { status: 'mastered', rows: view.mastered, emptyLabel: 'No mastered words yet.' },
  ]

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
        <h2 className="text-base font-semibold text-foreground">Learning</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Words from {liveStudent.name}&apos;s lesson vault — same statuses as in class. Soft words
          (Not checked + Practising) can be copied onto the next class.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          <Link
            href={`/students/${studentId}?tab=classes`}
            className="font-medium text-[var(--brand-blue)] hover:underline"
          >
            Back to classes
          </Link>
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {statusSections.map((section) => (
          <VaultWordSection
            key={section.status}
            title={learningStatusLabel(section.status)}
            emptyLabel={section.emptyLabel}
            rows={section.rows}
            onMove={handleVaultMove}
            onHide={handleVaultHide}
            busy={busy}
          />
        ))}
      </div>

      <AddedByYouSection
        rows={view.addedByYou}
        onMove={handleManualMove}
        onRemove={handleManualHide}
        busy={busy}
      />

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <h3 className="text-sm font-semibold text-foreground">Add a word</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Only for words that never came from the book. Prefer Save to vault while reading.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-background px-3 py-2 text-sm"
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            placeholder="Type a word"
            disabled={busy}
          />
          <select
            className="rounded-md border border-[var(--border)] bg-background px-3 py-2 text-sm"
            value={newStrength}
            onChange={(e) => setNewStrength(e.target.value as StudentWordReviewStrength)}
            disabled={busy}
          >
            <option value="needs_practice">Needs practice</option>
            <option value="strong">Going well</option>
          </select>
          <Button type="button" onClick={handleAddWord} disabled={busy || !newWord.trim()}>
            Add
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={handleApplyToNextClass}
          disabled={busy || view.practiceWords.length === 0}
        >
          Use for next class
        </Button>
        {view.practiceWords.length > 0 ? (
          <p className="self-center text-xs text-muted-foreground">
            {view.practiceWords.length} soft word{view.practiceWords.length === 1 ? '' : 's'}
          </p>
        ) : null}
      </div>
    </div>
  )
}
