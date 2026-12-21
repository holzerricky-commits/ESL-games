'use client'

import { useEffect, useRef, useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { HomeworkReviewWorkspace } from '@/components/students/homework-review-workspace'
import { DURABLE_DISK_DISABLED_ERROR } from '@/lib/local-data/durable-disk-response'
import {
  commitHomeworkTeacherDecision,
  getHomeworkStore,
  hydrateHomeworkFromDisk,
  isHomeworkDiskActive,
  requestHomeworkAnalysis,
  uploadHomeworkFile,
} from '@/lib/local-data/homework-disk-client'
import {
  analysesNewestFirst,
  classCanReceiveHomeworkActivity,
  compactHomeworkReviewStatus,
  HOMEWORK_DISK_FILES_MESSAGE,
  runHomeworkUploadBatch,
  type HomeworkUploadProgress,
} from '@/lib/students/homework-review-presentation'
import { addedHomeworkSuggestionIds } from '@/lib/students/class-card-plan'
import { homeworkReviewRowLabel } from '@/lib/students/class-card-presentation'
import { addHomeworkSuggestionPlanItem, getStudentClassSessionById } from '@/lib/students/selectors'
import { getStudents } from '@/lib/storage'
import type { HomeworkAnalysisRecord, HomeworkAssignment } from '@/lib/students/homework'

export function HomeworkReviewPanel({
  studentId,
  sessionId,
  assignmentId,
  label,
  canAddToClass,
  onChanged,
  open,
  onOpenChange,
  showRow = true,
}: {
  studentId: string
  sessionId: string
  assignmentId: string
  label?: string
  canAddToClass?: boolean
  onChanged?: () => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showRow?: boolean
}) {
  const initial = getHomeworkStore().byStudent[studentId]?.assignments[assignmentId] ?? null
  const [assignment, setAssignment] = useState<HomeworkAssignment | null>(initial)
  const [ready, setReady] = useState(initial != null)
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const [note, setNote] = useState(initial?.teacherReviewNote ?? '')
  const [diskChecked, setDiskChecked] = useState(false)
  const [uploading, setUploading] = useState<HomeworkUploadProgress | null>(null)
  const [readingSubmissionId, setReadingSubmissionId] = useState<string | null>(null)
  const [noteSaving, setNoteSaving] = useState(false)
  const [pendingDecisionId, setPendingDecisionId] = useState<string | null>(null)
  const [pendingAddId, setPendingAddId] = useState<string | null>(null)
  const [uploadMessage, setUploadMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [uploadFocus, setUploadFocus] = useState<{ submissionId: string; token: number } | null>(null)
  const [analysisFocus, setAnalysisFocus] = useState<{
    submissionId: string
    analysisId: string
    token: number
  } | null>(null)
  const focusToken = useRef(0)
  const sheetOpen = open ?? uncontrolledOpen

  function setSheetOpen(next: boolean) {
    if (open === undefined) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }

  useEffect(() => {
    let cancelled = false
    void hydrateHomeworkFromDisk()
      .then(() => {
        if (cancelled) return
        const next = getHomeworkStore().byStudent[studentId]?.assignments[assignmentId] ?? null
        setAssignment(next)
        setNote(next?.teacherReviewNote ?? '')
        setDiskChecked(true)
        setReady(true)
      })
      .catch(() => {
        if (cancelled) return
        setDiskChecked(true)
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [assignmentId, studentId])

  const diskReady = isHomeworkDiskActive()
  const canAdd = canAddToClass ?? classCanAdd(studentId, sessionId)
  const title = label?.trim() || assignment?.description?.trim() || ''
  const status = ready ? compactHomeworkReviewStatus(assignment) : null
  const rowText = [homeworkReviewRowLabel(title), status].filter(Boolean).join(' · ')

  function remember(next: HomeworkAssignment) {
    setAssignment(next)
  }

  function nextToken(): number {
    focusToken.current += 1
    return focusToken.current
  }

  async function onUpload(files: readonly File[], submissionId?: string) {
    if (files.length === 0) return
    setUploadMessage('')
    setActionError('')
    let latest: HomeworkAssignment | null = null
    try {
      const result = await runHomeworkUploadBatch({
        files,
        submissionId,
        onProgress: setUploading,
        upload: async (file, batchId) => {
          const saved = await uploadHomeworkFile({
            studentId,
            assignmentId,
            file,
            ...(batchId ? { submissionId: batchId } : {}),
          })
          if (!saved.ok) {
            return {
              ok: false as const,
              error: saved.error === DURABLE_DISK_DISABLED_ERROR ? HOMEWORK_DISK_FILES_MESSAGE : saved.error,
            }
          }
          latest = saved.assignment
          return { ok: true as const, submissionId: saved.submissionId }
        },
      })
      if (latest) remember(latest)
      if (result.saved.length > 0 && result.submissionId) {
        setUploadFocus({ submissionId: result.submissionId, token: nextToken() })
      }
      setUploadMessage(result.message)
    } finally {
      setUploading(null)
    }
  }

  async function onRead(submissionId: string) {
    setReadingSubmissionId(submissionId)
    setActionError('')
    try {
      const saved = await requestHomeworkAnalysis({ studentId, assignmentId, submissionId })
      if (!saved.ok) {
        setActionError(saved.error === DURABLE_DISK_DISABLED_ERROR ? HOMEWORK_DISK_FILES_MESSAGE : saved.error)
        return
      }
      remember(saved.assignment)
      const submission = saved.assignment.submissions?.find((row) => row.id === submissionId)
      const newest = analysesNewestFirst(submission)[0]
      if (newest) {
        setAnalysisFocus({ submissionId, analysisId: newest.id, token: nextToken() })
      }
    } finally {
      setReadingSubmissionId(null)
    }
  }

  async function onSaveNote() {
    setNoteSaving(true)
    setActionError('')
    try {
      const saved = await commitHomeworkTeacherDecision({
        action: 'decide',
        studentId,
        assignmentId,
        note,
      })
      if (!saved.ok) {
        setActionError(saved.error)
        return
      }
      remember(saved.assignment)
      setNote(saved.assignment.teacherReviewNote ?? '')
    } finally {
      setNoteSaving(false)
    }
  }

  async function onDecision(suggestionId: string, decision: 'accepted' | 'rejected') {
    setPendingDecisionId(suggestionId)
    setActionError('')
    try {
      const saved = await commitHomeworkTeacherDecision({
        action: 'decide',
        studentId,
        assignmentId,
        decisions: { [suggestionId]: decision },
      })
      if (!saved.ok) {
        setActionError(saved.error)
        return
      }
      remember(saved.assignment)
    } finally {
      setPendingDecisionId(null)
    }
  }

  async function onAdd(analysis: HomeworkAnalysisRecord, suggestionId: string) {
    const suggestion = analysis.result?.suggestions.find((row) => row.id === suggestionId)
    if (!suggestion || !canAdd) return
    setPendingAddId(suggestionId)
    setActionError('')
    try {
      const saved = await commitHomeworkTeacherDecision({
        action: 'decide',
        studentId,
        assignmentId,
        decisions: { [suggestionId]: 'accepted' },
      })
      if (!saved.ok) {
        setActionError(saved.error)
        return
      }
      const added = addHomeworkSuggestionPlanItem(studentId, sessionId, {
        label: suggestion.label,
        objective: suggestion.detail,
        homeworkAssignmentId: assignmentId,
        homeworkAnalysisId: analysis.id,
        homeworkSuggestionId: suggestionId,
      })
      if (!added.ok) {
        setActionError(added.error)
        return
      }
      remember(saved.assignment)
      onChanged?.()
    } finally {
      setPendingAddId(null)
    }
  }

  return (
    <div className="min-w-0">
      {showRow ? (
        <div className="flex min-h-7 min-w-0 items-center gap-2">
          <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <p className="min-w-0 flex-1 truncate text-[13px] text-foreground" title={rowText}>
            {homeworkReviewRowLabel(title)}
            {status ? <span className="text-muted-foreground"> · {status}</span> : null}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 shrink-0 px-2 text-xs"
            onClick={() => setSheetOpen(true)}
          >
            Open
          </Button>
        </div>
      ) : null}
      {sheetOpen ? (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            data-book-overlay-modal=""
            side="right"
            className="flex h-full w-[min(960px,96vw)] max-w-none flex-col gap-0 overflow-hidden border-l border-border/60 bg-[var(--surface-1)] p-0 shadow-[-12px_0_40px_-24px_rgba(0,0,0,0.35)] sm:max-w-none"
          >
            <SheetHeader className="shrink-0 border-b border-border/60 bg-[var(--surface-2)] px-4 py-3 pr-10 text-left">
              <SheetTitle className="text-[17px] font-semibold tracking-tight">Homework review</SheetTitle>
              <SheetDescription className="line-clamp-2 text-sm">
                {assignment?.description?.trim() || title || 'Student homework for this class.'}
              </SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <HomeworkReviewWorkspace
                studentId={studentId}
                assignment={assignment}
                diskReady={diskChecked && diskReady}
                diskWarning={diskChecked && !diskReady}
                canAddToClass={canAdd}
                uploading={uploading}
                readingSubmissionId={readingSubmissionId}
                uploadMessage={uploadMessage}
                actionError={actionError}
                note={note}
                onNoteChange={setNote}
                onSaveNote={() => void onSaveNote()}
                noteSaving={noteSaving}
                onUpload={(files, submissionId) => void onUpload(files, submissionId)}
                onRead={(submissionId) => void onRead(submissionId)}
                onDecision={(suggestionId, decision) => void onDecision(suggestionId, decision)}
                onAdd={(analysis, suggestionId) => void onAdd(analysis, suggestionId)}
                pendingDecisionId={pendingDecisionId}
                pendingAddId={pendingAddId}
                addedSuggestionIds={addedHomeworkSuggestionIds(getStudentClassSessionById(studentId, sessionId))}
                uploadFocus={uploadFocus}
                analysisFocus={analysisFocus}
              />
            </div>
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  )
}

function classCanAdd(studentId: string, sessionId: string): boolean {
  const student = getStudents().find((row) => row.id === studentId)
  const status = student?.scheduledClasses?.find((row) => row.id === sessionId)?.status
  return classCanReceiveHomeworkActivity(status)
}
