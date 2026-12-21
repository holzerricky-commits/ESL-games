'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { HOMEWORK_NOTE_MAX, homeworkFileUrl, type HomeworkAnalysisRecord, type HomeworkAssignment, type HomeworkSubmissionRecord } from '@/lib/students/homework'
import {
  analysesNewestFirst,
  HOMEWORK_CLOSED_CLASS_ADD_MESSAGE,
  HOMEWORK_DISK_FILES_MESSAGE,
  readingForSubmission,
  uploadProgressLabel,
  type HomeworkUploadProgress,
} from '@/lib/students/homework-review-presentation'
import { cn } from '@/lib/utils'

export function HomeworkReviewWorkspace({
  studentId,
  assignment,
  diskReady = true,
  diskWarning = false,
  canAddToClass = true,
  uploading = null,
  readingSubmissionId = null,
  uploadMessage = '',
  actionError = '',
  note,
  onNoteChange,
  onSaveNote,
  noteSaving = false,
  onUpload,
  onRead,
  onDecision,
  onAdd,
  pendingDecisionId = null,
  pendingAddId = null,
  addedSuggestionIds,
  uploadFocus = null,
  analysisFocus = null,
}: {
  studentId: string
  assignment: HomeworkAssignment | null
  diskReady?: boolean
  diskWarning?: boolean
  canAddToClass?: boolean
  uploading?: HomeworkUploadProgress | null
  readingSubmissionId?: string | null
  uploadMessage?: string
  actionError?: string
  note?: string
  onNoteChange?: (value: string) => void
  onSaveNote?: () => void
  noteSaving?: boolean
  onUpload?: (files: readonly File[], submissionId?: string) => void
  onRead?: (submissionId: string) => void
  onDecision?: (suggestionId: string, decision: 'accepted' | 'rejected') => void
  onAdd?: (analysis: HomeworkAnalysisRecord, suggestionId: string) => void
  pendingDecisionId?: string | null
  pendingAddId?: string | null
  /** Suggestions already on this class's plan. They show as added. */
  addedSuggestionIds?: ReadonlySet<string>
  uploadFocus?: { submissionId: string; token: number } | null
  analysisFocus?: { submissionId: string; analysisId: string; token: number } | null
}) {
  const submissions = [...(assignment?.submissions ?? [])].sort(bySubmitted)
  const initial = submissions[0] ?? null
  const [submissionId, setSubmissionId] = useState<string | null>(initial?.id ?? null)
  const [fileIndex, setFileIndex] = useState(0)
  const [analysisId, setAnalysisId] = useState<string | null>(readingForSubmission(initial)?.id ?? null)
  const [pdfPage, setPdfPage] = useState(1)
  const [pdfPageCount, setPdfPageCount] = useState(0)
  const [draftNote, setDraftNote] = useState(assignment?.teacherReviewNote ?? '')
  const inputRef = useRef<HTMLInputElement>(null)
  const modeRef = useRef<string>('new')
  const submissionIdRef = useRef(submissionId)
  const submissionsRef = useRef(submissions)
  submissionIdRef.current = submissionId
  submissionsRef.current = submissions

  const submissionKey = submissions.map((row) => row.id).join('|')

  useEffect(() => {
    const current = submissionsRef.current
    if (current.length === 0) return
    if (submissionId && current.some((row) => row.id === submissionId)) return
    const next = current[0]
    setSubmissionId(next.id)
    setFileIndex(0)
    setPdfPage(1)
    setPdfPageCount(0)
    setAnalysisId(readingForSubmission(next)?.id ?? null)
  }, [submissionKey, submissionId])

  const noteValue = note ?? draftNote
  const setNote = onNoteChange ?? setDraftNote
  const selected = submissions.find((row) => row.id === submissionId) ?? submissions[0] ?? null
  const safeIndex =
    selected && selected.files.length > 0 ? Math.min(fileIndex, selected.files.length - 1) : 0
  const file = selected && selected.files.length > 0 ? selected.files[safeIndex] ?? null : null
  const analyses = analysesNewestFirst(selected)
  const selectedAnalysis =
    analyses.find((row) => row.id === analysisId) ?? readingForSubmission(selected)
  const isReading = Boolean(selected && readingSubmissionId === selected.id)

  useEffect(() => {
    if (!uploadFocus) return
    const submission = submissionsRef.current.find((row) => row.id === uploadFocus.submissionId) ?? null
    if (submissionIdRef.current !== uploadFocus.submissionId) {
      setAnalysisId(readingForSubmission(submission)?.id ?? null)
    }
    setSubmissionId(uploadFocus.submissionId)
    if (submission && submission.files.length > 0) setFileIndex(submission.files.length - 1)
    setPdfPage(1)
    setPdfPageCount(0)
  }, [uploadFocus])

  useEffect(() => {
    if (!analysisFocus) return
    setSubmissionId(analysisFocus.submissionId)
    setAnalysisId(analysisFocus.analysisId)
  }, [analysisFocus])

  function selectSubmission(id: string) {
    const next = submissions.find((row) => row.id === id) ?? null
    setSubmissionId(id)
    setFileIndex(0)
    setPdfPage(1)
    setPdfPageCount(0)
    setAnalysisId(readingForSubmission(next)?.id ?? null)
  }

  function selectFile(index: number) {
    setFileIndex(index)
    setPdfPage(1)
    setPdfPageCount(0)
  }

  function pickFiles(target: string) {
    modeRef.current = target
    inputRef.current?.click()
  }

  const uploadsLocked = !diskReady || uploading != null

  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <div className="space-y-3" aria-busy={uploading != null}>
        {submissions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No work uploaded yet.</p>
        ) : submissions.length === 1 ? (
          <p className="text-xs text-muted-foreground">
            This submission · {formatWhen(submissions[0].submittedAt)} · {fileCount(submissions[0].files.length)}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Submissions">
            {submissions.map((submission) => {
              const active = submission.id === selected?.id
              return (
                <button
                  key={submission.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs',
                    active
                      ? 'border-[var(--brand-blue)] bg-[var(--brand-blue)]/10 text-foreground'
                      : 'border-border/70 text-muted-foreground hover:text-foreground',
                  )}
                  onClick={() => selectSubmission(submission.id)}
                >
                  {formatWhen(submission.submittedAt)} · {fileCount(submission.files.length)}
                  {readingSubmissionId === submission.id ? ' · Reading…' : ''}
                </button>
              )
            })}
          </div>
        )}

        {selected && selected.files.length > 0 ? (
          <>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {selected.files.map((row, index) => {
                const active = file?.id === row.id
                const url = homeworkFileUrl(studentId, assignment?.id ?? '', selected.id, row.id)
                return (
                  <button
                    key={row.id}
                    type="button"
                    aria-label={row.originalName}
                    aria-pressed={active}
                    className={cn(
                      'h-16 w-16 shrink-0 overflow-hidden rounded-md border bg-white',
                      active ? 'border-[var(--brand-blue)] ring-2 ring-[var(--brand-blue)]/30' : 'border-border/70',
                    )}
                    onClick={() => selectFile(index)}
                  >
                    {row.mime === 'application/pdf' ? (
                      <span className="flex h-full w-full items-center justify-center text-[11px] font-semibold text-muted-foreground">
                        PDF
                      </span>
                    ) : (
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    )}
                  </button>
                )
              })}
            </div>
            {file ? (
              <div className="space-y-2">
                <div className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-white p-3">
                  <FilePreview
                    studentId={studentId}
                    assignmentId={assignment?.id ?? ''}
                    submissionId={selected.id}
                    file={file}
                    page={pdfPage}
                    onPageCount={setPdfPageCount}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {selected.files.length > 1 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={safeIndex <= 0}
                      onClick={() => selectFile(Math.max(0, safeIndex - 1))}
                    >
                      Previous file
                    </Button>
                  ) : null}
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {safeIndex + 1} of {selected.files.length}
                  </span>
                  {selected.files.length > 1 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={safeIndex >= selected.files.length - 1}
                      onClick={() => selectFile(Math.min(selected.files.length - 1, safeIndex + 1))}
                    >
                      Next file
                    </Button>
                  ) : null}
                  <a
                    className="text-xs text-foreground underline"
                    href={homeworkFileUrl(studentId, assignment?.id ?? '', selected.id, file.id)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open original
                  </a>
                </div>
                <p className="truncate text-xs text-muted-foreground">{file.originalName}</p>
                {file.mime === 'application/pdf' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pdfPage <= 1}
                      onClick={() => setPdfPage((page) => Math.max(1, page - 1))}
                    >
                      Previous page
                    </Button>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      Page {pdfPage}
                      {pdfPageCount > 0 ? ` of ${pdfPageCount}` : ''}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pdfPageCount === 0 || pdfPage >= pdfPageCount}
                      onClick={() => setPdfPage((page) => page + 1)}
                    >
                      Next page
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}

        {uploading ? (
          <p className="text-sm text-foreground" aria-live="polite">
            {uploadProgressLabel(uploading)}
          </p>
        ) : null}
        {uploadMessage ? (
          <p className="text-sm text-foreground" aria-live="polite">
            {uploadMessage}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {selected ? (
            <Button type="button" size="sm" variant="outline" disabled={uploadsLocked} onClick={() => pickFiles(selected.id)}>
              Add to this submission
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={uploadsLocked}
            onClick={() => pickFiles('new')}
          >
            {selected ? 'New submission' : 'Add photos or a PDF'}
          </Button>
        </div>
        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          tabIndex={-1}
          accept="image/jpeg,image/png,image/webp,application/pdf"
          multiple
          disabled={uploadsLocked}
          aria-hidden
          onChange={(event) => {
            const picked = event.target.files ? Array.from(event.target.files) : []
            event.target.value = ''
            if (picked.length === 0) return
            const target = modeRef.current
            onUpload?.(picked, target === 'new' ? undefined : target)
          }}
        />
        {diskWarning ? <p className="text-xs text-muted-foreground">{HOMEWORK_DISK_FILES_MESSAGE}</p> : null}
      </div>

      <div className="space-y-3" aria-busy={isReading}>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Assignment</p>
          <p className="mt-1 text-sm text-foreground">{assignment?.description?.trim() || 'Homework'}</p>
          {assignment?.status === 'reviewed' ? (
            <p className="mt-1 text-xs text-muted-foreground">Recorded in END CLASS.</p>
          ) : null}
        </div>

        {selected ? (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Reading</p>
            {isReading ? <p className="text-sm text-foreground">Reading this submission…</p> : null}
            {!selectedAnalysis && !isReading ? <p className="text-sm text-muted-foreground">Not read yet.</p> : null}
            {selectedAnalysis ? (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Reading for this submission.</p>
                {selectedAnalysis.status === 'failed' ? (
                  <p className="text-sm text-[var(--brand-red)]">
                    {selectedAnalysis.error?.trim() || 'Could not read this work.'}
                  </p>
                ) : null}
                {selectedAnalysis.status === 'succeeded' && selectedAnalysis.result
                  ? selectedAnalysis.result.items.map((item, index) => (
                      <p key={`${selectedAnalysis.id}-${index}`} className="text-sm text-foreground">
                        <span className="font-semibold">{verdictLabel(item.verdict)}. </span>
                        {item.studentAnswer} — {item.reason}
                      </p>
                    ))
                  : null}
                {selectedAnalysis.status === 'succeeded'
                  ? selectedAnalysis.result?.patterns.map((pattern) => (
                      <p key={pattern} className="text-sm text-muted-foreground">
                        {pattern}
                      </p>
                    ))
                  : null}
              </div>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={readingSubmissionId != null}
              onClick={() => onRead?.(selected.id)}
            >
              {isReading ? 'Reading…' : 'Read this work'}
            </Button>
            {analyses.length > 1 ? (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Readings</p>
                <ul className="space-y-1">
                  {analyses.map((analysis) => {
                    const active = analysis.id === selectedAnalysis?.id
                    return (
                      <li key={analysis.id}>
                        <button
                          type="button"
                          aria-pressed={active}
                          className={cn(
                            'rounded-md px-2 py-1 text-left text-xs',
                            active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground',
                          )}
                          onClick={() => setAnalysisId(analysis.id)}
                        >
                          {formatWhen(analysis.createdAt)} · {analysis.status === 'succeeded' ? 'Read' : 'Could not read'}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : null}
            {selectedAnalysis?.status === 'succeeded' && selectedAnalysis.result?.suggestions.length ? (
              <div className="space-y-2">
                {!canAddToClass ? (
                  <p className="text-xs text-muted-foreground">{HOMEWORK_CLOSED_CLASS_ADD_MESSAGE}</p>
                ) : null}
                {selectedAnalysis.result.suggestions.map((suggestion) => {
                  const decision = assignment?.suggestionDecisions?.[suggestion.id]
                  const pending = pendingDecisionId === suggestion.id || pendingAddId === suggestion.id
                  return (
                    <div key={suggestion.id} className="rounded-md border border-[var(--border)] bg-white px-3 py-2">
                      <p className="text-sm font-medium text-foreground">{suggestion.label}</p>
                      {suggestion.detail ? <p className="text-xs text-muted-foreground">{suggestion.detail}</p> : null}
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => onDecision?.(suggestion.id, 'accepted')}
                        >
                          {decision === 'accepted' ? 'Accepted' : 'Accept'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => onDecision?.(suggestion.id, 'rejected')}
                        >
                          {decision === 'rejected' ? 'Rejected' : 'Reject'}
                        </Button>
                        {addedSuggestionIds?.has(suggestion.id) ? (
                          <Button type="button" size="sm" variant="secondary" disabled aria-live="polite">
                            Added to class
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            disabled={!canAddToClass || pending}
                            onClick={() => onAdd?.(selectedAnalysis, suggestion.id)}
                          >
                            Add to this class
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        <label className="block space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Review note</span>
          <textarea
            className="min-h-[72px] w-full rounded-md border border-[var(--border)] bg-background px-2 py-1 text-sm"
            maxLength={HOMEWORK_NOTE_MAX}
            value={noteValue}
            onChange={(event) => setNote(event.target.value)}
            aria-label="Review note"
          />
        </label>
        <Button type="button" size="sm" variant="outline" disabled={noteSaving} onClick={() => onSaveNote?.()}>
          Save note
        </Button>
        {actionError ? <p className="text-sm text-[var(--brand-red)]">{actionError}</p> : null}
      </div>
    </div>
  )
}

function FilePreview({
  studentId,
  assignmentId,
  submissionId,
  file,
  page,
  onPageCount,
}: {
  studentId: string
  assignmentId: string
  submissionId: string
  file: HomeworkSubmissionRecord['files'][number]
  page: number
  onPageCount: (count: number) => void
}) {
  const url = homeworkFileUrl(studentId, assignmentId, submissionId, file.id)
  if (file.mime === 'application/pdf') {
    return <PdfPreviewSlot url={url} page={page} onPageCount={onPageCount} />
  }
  return <img src={url} alt={file.originalName} className="max-h-[min(70vh,640px)] w-full object-contain" />
}

function PdfPreviewSlot({
  url,
  page,
  onPageCount,
}: {
  url: string
  page: number
  onPageCount: (count: number) => void
}) {
  const [Preview, setPreview] = useState<typeof import('./homework-pdf-preview').HomeworkPdfPreview | null>(null)

  useEffect(() => {
    let cancelled = false
    void import('./homework-pdf-preview').then((mod) => {
      if (!cancelled) setPreview(() => mod.HomeworkPdfPreview)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!Preview) return <p className="text-xs text-muted-foreground">Opening PDF…</p>
  return <Preview url={url} page={page} onPageCount={onPageCount} />
}

function fileCount(count: number): string {
  return `${count} ${count === 1 ? 'file' : 'files'}`
}

function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString()
}

function bySubmitted(a: HomeworkSubmissionRecord, b: HomeworkSubmissionRecord): number {
  const time = b.submittedAt.localeCompare(a.submittedAt)
  if (time !== 0) return time
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
}

function verdictLabel(verdict: 'correct' | 'incorrect' | 'unclear'): string {
  if (verdict === 'correct') return 'Correct'
  if (verdict === 'incorrect') return 'Incorrect'
  return 'Unclear'
}
