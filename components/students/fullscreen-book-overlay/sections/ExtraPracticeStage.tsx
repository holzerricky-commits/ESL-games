'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { isBookOverlayKeyboardTypingTarget } from '@/lib/books/book-overlay-keyboard-guards'
import {
  sanitizeLessonFrameRecord,
  type LessonFrameRecord,
} from '@/lib/books/lesson-frame'
import {
  draftPracticeSheetsFromUnit,
  draftProposalSubtitle,
  unitHasLessonOutline,
  type DraftFromUnitLesson,
} from '@/lib/practice-sheets/draft-from-unit'
import {
  isPracticeVocabularyDiceSheet,
  pickPracticeDiceBoardIndex,
  practiceDiceBoards,
  resolvePracticeDiceRoll,
  rollPracticeDice,
  type PracticeDiceRollResult,
} from '@/lib/practice-sheets/dice'
import {
  practiceGivePlayHeader,
  practiceSheetOpenModePathLabelForSheet,
  resolvePracticeSheetOpenMode,
} from '@/lib/practice-sheets/open-mode'
import {
  PRACTICE_FILL_BLANK,
  PRACTICE_FOCUS_KINDS,
  PRACTICE_SHEET_TYPE_CHOOSE,
  PRACTICE_SHEET_TYPE_FILL,
  PRACTICE_SHEET_TYPE_GIVE,
  buildPracticeChooseSheetFromDraft,
  buildPracticeFillSheetFromDraft,
  buildPracticeGiveSheetFromDraft,
  createPracticeItemId,
  derivePracticeFillWordBank,
  derivePracticeFillWordBankFromAnswers,
  emptyPracticeChooseSelections,
  emptyPracticeFillSelections,
  emptyPracticeGiveMarks,
  emptyPracticeSheetPlaceFields,
  gradePracticeChooseSelections,
  gradePracticeFillSelections,
  isPracticeChooseSheet,
  isPracticeFillSheet,
  isPracticeGiveSheet,
  practiceFocusKindLabel,
  practiceGiveMarksSummary,
  practiceSheetFocusTitle,
  practiceSheetPlaceLabel,
  practiceSheetResultFromGrade,
  practiceSheetResultSummary,
  practiceSheetStillToTryCount,
  practiceSheetTypeLabel,
  practiceSheetWelcomeLabel,
  restorePracticeChooseFromResult,
  restorePracticeFillFromResult,
  restorePracticeGiveFromResult,
  sheetsForUnit,
  sheetsOutsideUnit,
  sortSheetsForUnitPath,
  splitPracticeFillPrompt,
  type PracticeChooseSelections,
  type PracticeChooseSheet,
  type PracticeFillSelections,
  type PracticeFillSheet,
  type PracticeFocusKind,
  type PracticeGiveMarks,
  type PracticeGiveSheet,
  type PracticeItemResult,
  type PracticeSheet,
  type PracticeSheetGrade,
  type PracticeSheetPlaceFields,
  type PracticeSheetResult,
  type PracticeSheetType,
} from '@/lib/practice-sheets/types'
import { cn } from '@/lib/utils'

type View = 'list' | 'pick-type' | 'edit' | 'play' | 'draft-confirm'

type ChooseDraftItem = {
  id: string
  prompt: string
  choices: string[]
  correctIndex: number
}

type FillDraftItem = {
  id: string
  prompt: string
  answer: string
}

type GiveDraftItem = {
  id: string
  cue: string
  form: string
  answer: string
}

type ExtraPracticeStageProps = {
  studentId: string
  /** Open book place — defaults for new sheets. */
  bookId: string | null
  unitId: string | null
  lessonId: string | null
  unitTitle?: string | null
  lessonTitle?: string | null
  /** Unit lesson outline — used by Draft from unit. */
  unitLessons?: readonly DraftFromUnitLesson[]
  /** Path draft/update only in PREPARE — hidden in live class. */
  isPrepMode?: boolean
  sheets: readonly PracticeSheet[]
  hydrated: boolean
  onSaveSheet: (sheet: PracticeSheet) => PracticeSheet | null
  onDeleteSheet: (sheetId: string) => boolean
  getResult: (studentId: string, sheetId: string) => PracticeSheetResult | null
  onSaveResult: (studentId: string, result: PracticeSheetResult) => PracticeSheetResult | null
  onMarkItem: (
    studentId: string,
    sheetId: string,
    itemId: string,
    mark: PracticeItemResult,
  ) => PracticeSheetResult | null
  onClearResult: (studentId: string, sheetId: string) => boolean
  onClose: () => void
}

const HEADER_BTN =
  'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-35'

const PANEL_SCROLL = cn(
  '[scrollbar-width:thin] [scrollbar-color:#52525b_transparent]',
  '[&::-webkit-scrollbar]:w-1.5',
  '[&::-webkit-scrollbar-track]:bg-transparent',
  '[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#52525b]',
)

function emptyChooseDraftItem(): ChooseDraftItem {
  return {
    id: createPracticeItemId(),
    prompt: '',
    choices: ['', '', '', ''],
    correctIndex: 0,
  }
}

function emptyFillDraftItem(): FillDraftItem {
  return {
    id: createPracticeItemId(),
    prompt: '',
    answer: '',
  }
}

function emptyGiveDraftItem(): GiveDraftItem {
  return {
    id: createPracticeItemId(),
    cue: '',
    form: '',
    answer: '',
  }
}

function chooseSheetToDraft(sheet: PracticeChooseSheet): { title: string; items: ChooseDraftItem[] } {
  return {
    title: sheet.title,
    items: sheet.items.map((item) => {
      const choices = [...item.choices]
      while (choices.length < 4) choices.push('')
      return {
        id: item.id,
        prompt: item.prompt,
        choices: choices.slice(0, 4),
        correctIndex: item.correctIndex,
      }
    }),
  }
}

function fillSheetToDraft(sheet: PracticeFillSheet): { title: string; items: FillDraftItem[] } {
  return {
    title: sheet.title,
    items: sheet.items.map((item) => ({
      id: item.id,
      prompt: item.prompt,
      answer: item.answer,
    })),
  }
}

function giveSheetToDraft(sheet: PracticeGiveSheet): { title: string; items: GiveDraftItem[] } {
  return {
    title: sheet.title,
    items: sheet.items.map((item) => ({
      id: item.id,
      cue: item.cue,
      form: item.form,
      answer: item.answer,
    })),
  }
}

function choiceTone(args: {
  checked: boolean
  isCorrect: boolean
  wrongPick: boolean
  selected: boolean
}): string {
  if (args.checked && args.isCorrect) {
    return 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100'
  }
  if (args.checked && args.wrongPick) {
    return 'border-rose-400/60 bg-rose-500/15 text-rose-100'
  }
  if (args.checked) {
    return 'border-white/10 bg-white/5 text-white/40'
  }
  if (args.selected) {
    return 'border-violet-400/70 bg-violet-500/20 text-white ring-1 ring-violet-300/40'
  }
  return 'border-white/15 bg-white/5 text-white/90 hover:border-white/30 hover:bg-white/10'
}

function blankTone(args: {
  checked: boolean
  hit: boolean | null
  selected: boolean
  focused: boolean
  filled: boolean
}): string {
  if (args.checked && args.hit === true) {
    return 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100'
  }
  if (args.checked && args.hit === false) {
    return 'border-rose-400/60 bg-rose-500/15 text-rose-100'
  }
  if (args.checked) {
    return 'border-white/10 bg-white/5 text-white/40'
  }
  if (args.focused) {
    return 'border-violet-400/70 bg-violet-500/20 text-white ring-1 ring-violet-300/40'
  }
  if (args.filled || args.selected) {
    return 'border-white/25 bg-white/10 text-white'
  }
  return 'border-dashed border-white/30 bg-white/5 text-white/45 hover:border-white/45'
}

function placeFromOpenPage(args: {
  bookId: string | null
  unitId: string | null
  lessonId: string | null
}): PracticeSheetPlaceFields {
  const bid = args.bookId?.trim() || null
  const uid = args.unitId?.trim() || null
  if (!bid || !uid) return emptyPracticeSheetPlaceFields()
  return {
    bookId: bid,
    unitId: uid,
    lessonId: args.lessonId?.trim() || null,
    partId: null,
    focusKind: null,
    focusTitle: '',
  }
}

function placeFromSheet(sheet: PracticeSheet): PracticeSheetPlaceFields {
  return {
    bookId: sheet.bookId,
    unitId: sheet.unitId,
    lessonId: sheet.lessonId,
    partId: sheet.partId,
    focusKind: sheet.focusKind,
    focusTitle: sheet.focusTitle,
  }
}

function describeDraftPlace(
  place: PracticeSheetPlaceFields,
  resolve: { unitTitle?: string | null; lessonTitle?: string | null; openLessonId?: string | null },
): string {
  if (!place.bookId || !place.unitId) return 'Unplaced — not tied to a book unit yet.'
  const unitBit = resolve.unitTitle?.trim() || 'This unit'
  if (!place.lessonId) return `${unitBit} · unit-level (all lessons)`
  if (resolve.openLessonId && place.lessonId === resolve.openLessonId) {
    const lessonBit = resolve.lessonTitle?.trim() || 'This lesson'
    return `${unitBit} · ${lessonBit}`
  }
  return `${unitBit} · lesson`
}

export function ExtraPracticeStage({
  studentId,
  bookId,
  unitId,
  lessonId,
  unitTitle = null,
  lessonTitle = null,
  unitLessons = [],
  isPrepMode = false,
  sheets,
  hydrated,
  onSaveSheet,
  onDeleteSheet,
  getResult,
  onSaveResult,
  onMarkItem,
  onClearResult,
  onClose,
}: ExtraPracticeStageProps) {
  const [view, setView] = useState<View>('list')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftType, setDraftType] = useState<PracticeSheetType>(PRACTICE_SHEET_TYPE_CHOOSE)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftPlace, setDraftPlace] = useState<PracticeSheetPlaceFields>(() => emptyPracticeSheetPlaceFields())
  const [chooseDraftItems, setChooseDraftItems] = useState<ChooseDraftItem[]>([emptyChooseDraftItem()])
  const [fillDraftItems, setFillDraftItems] = useState<FillDraftItem[]>([emptyFillDraftItem()])
  const [giveDraftItems, setGiveDraftItems] = useState<GiveDraftItem[]>([emptyGiveDraftItem()])
  const [draftProposals, setDraftProposals] = useState<PracticeSheet[]>([])
  const [draftKeepById, setDraftKeepById] = useState<Record<string, boolean>>({})
  const [draftBusy, setDraftBusy] = useState(false)
  const [playSheet, setPlaySheet] = useState<PracticeSheet | null>(null)
  const [chooseSelections, setChooseSelections] = useState<PracticeChooseSelections>({})
  const [fillSelections, setFillSelections] = useState<PracticeFillSelections>({})
  const [giveMarks, setGiveMarks] = useState<PracticeGiveMarks>({})
  const [focusedBlankId, setFocusedBlankId] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)
  const [grade, setGrade] = useState<PracticeSheetGrade | null>(null)
  const [diceBoardIndex, setDiceBoardIndex] = useState(0)
  const [diceCount, setDiceCount] = useState<1 | 2>(1)
  const [diceRoll, setDiceRoll] = useState<PracticeDiceRollResult | null>(null)

  const openPlace = useMemo(
    () => placeFromOpenPage({ bookId, unitId, lessonId }),
    [bookId, unitId, lessonId],
  )
  const hasOpenUnit = Boolean(openPlace.bookId && openPlace.unitId)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (isBookOverlayKeyboardTypingTarget()) return
      event.preventDefault()
      event.stopPropagation()
      if (view === 'play') {
        setView('list')
        resetPlayState()
        return
      }
      if (view === 'edit' || view === 'pick-type' || view === 'draft-confirm') {
        setView('list')
        setEditingId(null)
        setDraftProposals([])
        setDraftKeepById({})
        return
      }
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, view])

  const hasUnitPath = Boolean(bookId?.trim() && unitId?.trim())
  const unitPathSheets = useMemo(() => {
    if (!hasUnitPath || !bookId || !unitId) return [] as PracticeSheet[]
    return sortSheetsForUnitPath(sheetsForUnit(sheets, bookId, unitId), unitLessons)
  }, [hasUnitPath, bookId, unitId, sheets, unitLessons])
  const otherSheets = useMemo(() => {
    if (!hasUnitPath || !bookId || !unitId) return [] as PracticeSheet[]
    return sheetsOutsideUnit(sheets, bookId, unitId)
  }, [hasUnitPath, bookId, unitId, sheets])
  const flatSheets = useMemo(() => [...sheets], [sheets])
  const [otherOpen, setOtherOpen] = useState(false)

  const fillBankPreview = useMemo(
    () => derivePracticeFillWordBankFromAnswers(fillDraftItems.map((item) => item.answer)),
    [fillDraftItems],
  )

  const playFillBank = useMemo(() => {
    if (!playSheet || !isPracticeFillSheet(playSheet)) return [] as string[]
    return derivePracticeFillWordBank(playSheet)
  }, [playSheet])

  function resetPlayState() {
    setPlaySheet(null)
    setChecked(false)
    setGrade(null)
    setFocusedBlankId(null)
    setChooseSelections({})
    setFillSelections({})
    setGiveMarks({})
    setDiceBoardIndex(0)
    setDiceCount(1)
    setDiceRoll(null)
  }

  function startNew() {
    setEditingId(null)
    setView('pick-type')
  }

  function clearDraftConfirm() {
    setDraftProposals([])
    setDraftKeepById({})
    setDraftBusy(false)
  }

  async function startDraftFromUnit() {
    if (!bookId?.trim() || !unitId?.trim() || draftBusy) return
    setDraftBusy(true)
    try {
      let frames: LessonFrameRecord[] = []
      try {
        const res = await fetch(
          `/api/reading-lessons/frame?bookId=${encodeURIComponent(bookId.trim())}`,
        )
        const data = (await res.json().catch(() => null)) as
          | { ok?: boolean; frames?: unknown[] }
          | null
        if (res.ok && data?.ok) {
          frames = (Array.isArray(data.frames) ? data.frames : [])
            .map((raw) => {
              if (!raw || typeof raw !== 'object') return null
              return sanitizeLessonFrameRecord(
                raw as Partial<LessonFrameRecord> & {
                  bookId: string
                  unitId: string
                  lessonId: string
                },
              )
            })
            .filter((frame): frame is LessonFrameRecord => frame != null)
        }
      } catch {
        // Outline draft still works without frames.
      }

      const proposals = draftPracticeSheetsFromUnit({
        bookId: bookId.trim(),
        unitId: unitId.trim(),
        lessons: unitLessons,
        existingSheets: sheets,
        frames,
      })
      if (proposals.length === 0) {
        toast.message(
          !unitHasLessonOutline(unitLessons)
            ? 'This unit has no lesson outline yet.'
            : unitPathSheets.length > 0
              ? 'Nothing new to add for this unit.'
              : 'No vocabulary or language focuses to draft for this unit yet.',
        )
        return
      }
      const keep: Record<string, boolean> = {}
      for (const sheet of proposals) keep[sheet.id] = true
      setDraftProposals(proposals)
      setDraftKeepById(keep)
      setView('draft-confirm')
    } catch {
      toast.error('Could not draft from unit.')
    } finally {
      setDraftBusy(false)
    }
  }

  function openSheet(sheet: PracticeSheet) {
    if (resolvePracticeSheetOpenMode(sheet) === 'edit-shell') {
      startEdit(sheet)
      return
    }
    startPlay(sheet)
  }

  function confirmDraftFromUnit() {
    const selected = draftProposals.filter((sheet) => draftKeepById[sheet.id] !== false)
    if (selected.length === 0) {
      toast.message('Nothing selected.')
      return
    }
    const existingIds = new Set(sheets.map((sheet) => sheet.id))
    const updating = selected.some((sheet) => existingIds.has(sheet.id))
    let saved = 0
    for (const sheet of selected) {
      if (onSaveSheet(sheet)) saved += 1
    }
    if (saved === 0) {
      toast.error('Could not save drafts.')
      return
    }
    if (updating) {
      toast.success(
        saved === 1 ? 'Updated 1 focus.' : `Updated ${saved} focuses.`,
      )
    } else {
      toast.success(
        saved === 1 ? 'Added 1 focus to this unit.' : `Added ${saved} focuses to this unit.`,
      )
    }
    clearDraftConfirm()
    setView('list')
  }

  function startNewOfType(type: PracticeSheetType) {
    setEditingId(null)
    setDraftType(type)
    setDraftTitle('')
    setDraftPlace(placeFromOpenPage({ bookId, unitId, lessonId }))
    if (type === PRACTICE_SHEET_TYPE_FILL) {
      setFillDraftItems([emptyFillDraftItem()])
    } else if (type === PRACTICE_SHEET_TYPE_GIVE) {
      setGiveDraftItems([emptyGiveDraftItem()])
    } else {
      setChooseDraftItems([emptyChooseDraftItem()])
    }
    setView('edit')
  }

  function startEdit(sheet: PracticeSheet) {
    setEditingId(sheet.id)
    setDraftType(sheet.type)
    setDraftPlace(placeFromSheet(sheet))
    if (isPracticeFillSheet(sheet)) {
      const draft = fillSheetToDraft(sheet)
      setDraftTitle(draft.title)
      setFillDraftItems(draft.items)
    } else if (isPracticeGiveSheet(sheet)) {
      const draft = giveSheetToDraft(sheet)
      setDraftTitle(draft.title)
      setGiveDraftItems(draft.items)
    } else {
      const draft = chooseSheetToDraft(sheet)
      setDraftTitle(draft.title)
      setChooseDraftItems(draft.items)
    }
    setView('edit')
  }

  function startPlay(sheet: PracticeSheet) {
    const saved = getResult(studentId, sheet.id)
    if (isPracticeFillSheet(sheet)) {
      const restored = restorePracticeFillFromResult(sheet, saved)
      setPlaySheet(sheet)
      setFillSelections(restored.selections)
      setChooseSelections({})
      setGiveMarks({})
      setDiceRoll(null)
      setDiceBoardIndex(0)
      setChecked(restored.checked)
      setGrade(restored.grade)
      setFocusedBlankId(
        restored.checked
          ? null
          : sheet.items.find((item) => restored.selections[item.id] == null)?.id ?? sheet.items[0]?.id ?? null,
      )
    } else if (isPracticeGiveSheet(sheet)) {
      const marks = restorePracticeGiveFromResult(sheet, saved)
      setPlaySheet(sheet)
      setGiveMarks(marks)
      setChooseSelections({})
      setFillSelections({})
      setChecked(false)
      setGrade(null)
      setFocusedBlankId(null)
      setDiceRoll(null)
      setDiceCount(1)
      if (isPracticeVocabularyDiceSheet(sheet)) {
        setDiceBoardIndex(pickPracticeDiceBoardIndex(practiceDiceBoards(sheet), marks))
      } else {
        setDiceBoardIndex(0)
      }
    } else {
      const restored = restorePracticeChooseFromResult(sheet, saved)
      setPlaySheet(sheet)
      setChooseSelections(restored.selections)
      setFillSelections({})
      setGiveMarks({})
      setDiceRoll(null)
      setDiceBoardIndex(0)
      setChecked(restored.checked)
      setGrade(restored.grade)
      setFocusedBlankId(null)
    }
    setView('play')
  }

  function updateChooseItem(itemId: string, patch: Partial<ChooseDraftItem>) {
    setChooseDraftItems((prev) => prev.map((item) => (item.id === itemId ? { ...item, ...patch } : item)))
  }

  function updateChooseChoice(itemId: string, choiceIndex: number, value: string) {
    setChooseDraftItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item
        const choices = [...item.choices]
        choices[choiceIndex] = value
        return { ...item, choices }
      }),
    )
  }

  function updateFillItem(itemId: string, patch: Partial<FillDraftItem>) {
    setFillDraftItems((prev) => prev.map((item) => (item.id === itemId ? { ...item, ...patch } : item)))
  }

  function updateGiveItem(itemId: string, patch: Partial<GiveDraftItem>) {
    setGiveDraftItems((prev) => prev.map((item) => (item.id === itemId ? { ...item, ...patch } : item)))
  }

  function saveDraft() {
    const existing = editingId ? sheets.find((sheet) => sheet.id === editingId) : null
    const opts = {
      id: editingId ?? undefined,
      createdAt: existing?.createdAt,
      ...draftPlace,
    }
    const sheet =
      draftType === PRACTICE_SHEET_TYPE_FILL
        ? buildPracticeFillSheetFromDraft(
            { title: draftTitle, items: fillDraftItems, ...draftPlace },
            opts,
          )
        : draftType === PRACTICE_SHEET_TYPE_GIVE
          ? buildPracticeGiveSheetFromDraft(
              { title: draftTitle, items: giveDraftItems, ...draftPlace },
              opts,
            )
          : buildPracticeChooseSheetFromDraft(
              { title: draftTitle, items: chooseDraftItems, ...draftPlace },
              opts,
            )
    if (!sheet) {
      toast.error(
        draftType === PRACTICE_SHEET_TYPE_FILL
          ? `Add a title and at least one sentence with ${PRACTICE_FILL_BLANK} and an answer.`
          : draftType === PRACTICE_SHEET_TYPE_GIVE
            ? 'Add a title and at least one cue, form, and answer.'
            : 'Add a title and at least one item with 2–4 choices and a correct answer.',
      )
      return
    }
    const saved = onSaveSheet(sheet)
    if (!saved) {
      toast.error('Could not save the sheet yet. Wait a moment and try again.')
      return
    }
    toast.success(editingId ? 'Sheet updated' : 'Sheet saved')
    setView('list')
    setEditingId(null)
  }

  function removeSheet(sheetId: string) {
    if (!onDeleteSheet(sheetId)) return
    toast.success('Sheet deleted')
  }

  function onCheck() {
    if (!playSheet) return
    if (isPracticeFillSheet(playSheet)) {
      const unanswered = playSheet.items.some((item) => fillSelections[item.id] == null)
      if (unanswered) {
        toast.error('Fill every blank first.')
        return
      }
      const nextGrade = gradePracticeFillSelections(playSheet, fillSelections)
      setGrade(nextGrade)
      setChecked(true)
      setFocusedBlankId(null)
      onSaveResult(studentId, practiceSheetResultFromGrade(playSheet, nextGrade))
      return
    }
    if (!isPracticeChooseSheet(playSheet)) return
    const unanswered = playSheet.items.some((item) => chooseSelections[item.id] == null)
    if (unanswered) {
      toast.error('Pick an answer for every item first.')
      return
    }
    const nextGrade = gradePracticeChooseSelections(playSheet, chooseSelections)
    setGrade(nextGrade)
    setChecked(true)
    onSaveResult(studentId, practiceSheetResultFromGrade(playSheet, nextGrade))
  }

  function onTryAgain() {
    if (!playSheet) return
    if (isPracticeFillSheet(playSheet)) {
      setFillSelections(emptyPracticeFillSelections(playSheet))
      setFocusedBlankId(playSheet.items[0]?.id ?? null)
    } else if (isPracticeGiveSheet(playSheet)) {
      const cleared = emptyPracticeGiveMarks(playSheet)
      setGiveMarks(cleared)
      setDiceRoll(null)
      if (isPracticeVocabularyDiceSheet(playSheet)) {
        setDiceBoardIndex(pickPracticeDiceBoardIndex(practiceDiceBoards(playSheet), cleared))
      }
      onClearResult(studentId, playSheet.id)
    } else if (isPracticeChooseSheet(playSheet)) {
      setChooseSelections(emptyPracticeChooseSelections(playSheet))
    }
    setChecked(false)
    setGrade(null)
  }

  function onGiveMark(itemId: string, mark: PracticeItemResult) {
    if (!playSheet || !isPracticeGiveSheet(playSheet)) return
    if (giveMarks[itemId] === 'hit' || giveMarks[itemId] === 'miss') return
    setGiveMarks((prev) => ({ ...prev, [itemId]: mark }))
    const saved = onMarkItem(studentId, playSheet.id, itemId, mark)
    if (!saved) {
      toast.error('Could not save that mark yet.')
    }
  }

  function onDiceRoll() {
    if (!playSheet || !isPracticeVocabularyDiceSheet(playSheet)) return
    const boards = practiceDiceBoards(playSheet)
    const board = boards[diceBoardIndex]
    if (!board || board.words.length === 0) return
    const faces: number[] = []
    for (let i = 0; i < diceCount; i += 1) {
      faces.push(rollPracticeDice(board.words.length))
    }
    const resolved = resolvePracticeDiceRoll(board, diceCount, faces)
    if (!resolved) {
      toast.error('Could not roll.')
      return
    }
    setDiceRoll(resolved)
  }

  function onDiceMark(mark: PracticeItemResult) {
    if (!playSheet || !isPracticeVocabularyDiceSheet(playSheet) || !diceRoll) return
    let nextMarks = { ...giveMarks }
    let failed = false
    for (const itemId of diceRoll.itemIds) {
      nextMarks = { ...nextMarks, [itemId]: mark }
      const saved = onMarkItem(studentId, playSheet.id, itemId, mark)
      if (!saved) failed = true
    }
    setGiveMarks(nextMarks)
    setDiceRoll(null)
    if (failed) toast.error('Could not save that mark yet.')
    const boards = practiceDiceBoards(playSheet)
    const current = boards[diceBoardIndex]
    const stillOpen = current?.words.some((entry) => nextMarks[entry.itemId] !== 'hit')
    if (!stillOpen) {
      setDiceBoardIndex(pickPracticeDiceBoardIndex(boards, nextMarks))
    }
  }

  function placeBankWord(word: string) {
    if (!playSheet || !isPracticeFillSheet(playSheet) || checked) return
    const targetId =
      focusedBlankId && playSheet.items.some((item) => item.id === focusedBlankId)
        ? focusedBlankId
        : playSheet.items.find((item) => fillSelections[item.id] == null)?.id ?? null
    if (!targetId) return
    const nextSelections = { ...fillSelections, [targetId]: word }
    setFillSelections(nextSelections)
    const afterIndex = playSheet.items.findIndex((item) => item.id === targetId)
    let nextEmpty: string | null = null
    for (let i = afterIndex + 1; i < playSheet.items.length; i += 1) {
      if (nextSelections[playSheet.items[i].id] == null) {
        nextEmpty = playSheet.items[i].id
        break
      }
    }
    if (!nextEmpty) {
      for (let i = 0; i < afterIndex; i += 1) {
        if (nextSelections[playSheet.items[i].id] == null) {
          nextEmpty = playSheet.items[i].id
          break
        }
      }
    }
    setFocusedBlankId(nextEmpty)
  }

  const givePlaySummary =
    playSheet && isPracticeGiveSheet(playSheet) ? practiceGiveMarksSummary(playSheet, giveMarks) : null

  const diceBoards = useMemo(() => {
    if (!playSheet || !isPracticeVocabularyDiceSheet(playSheet)) return []
    return practiceDiceBoards(playSheet)
  }, [playSheet])
  const diceBoard = diceBoards[diceBoardIndex] ?? diceBoards[0] ?? null
  const diceStillToTry =
    playSheet && isPracticeVocabularyDiceSheet(playSheet)
      ? playSheet.items.filter((item) => giveMarks[item.id] !== 'hit').length
      : 0

  const headerTitle =
    view === 'pick-type'
      ? 'New sheet'
      : view === 'edit'
        ? editingId
          ? 'Edit sheet'
          : draftType === PRACTICE_SHEET_TYPE_FILL
            ? 'New Fill the gap'
            : draftType === PRACTICE_SHEET_TYPE_GIVE
              ? 'New Give the form'
              : 'New Choose the answer'
        : view === 'draft-confirm'
          ? 'Draft from unit'
          : view === 'play'
            ? playSheet && isPracticeVocabularyDiceSheet(playSheet)
              ? 'Dice'
              : playSheet?.title ?? 'Practice'
            : 'Extra practice'

  const draftSelectedCount = draftProposals.filter(
    (sheet) => draftKeepById[sheet.id] !== false,
  ).length

  const placeFocusFields = (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-white/45">Book place</p>
        <p className="mt-1.5 text-sm text-white/70">
          {describeDraftPlace(draftPlace, {
            unitTitle,
            lessonTitle,
            openLessonId: lessonId,
          })}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-white/15 bg-transparent text-white hover:bg-white/10"
            disabled={!hasOpenUnit}
            onClick={() => setDraftPlace(placeFromOpenPage({ bookId, unitId, lessonId }))}
          >
            Use this page
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-white/15 bg-transparent text-white hover:bg-white/10"
            disabled={!draftPlace.bookId || !draftPlace.unitId}
            onClick={() =>
              setDraftPlace((prev) => ({
                ...prev,
                lessonId: null,
                partId: null,
              }))
            }
          >
            Unit only
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-white/50 hover:bg-white/10 hover:text-white"
            onClick={() => setDraftPlace(emptyPracticeSheetPlaceFields())}
          >
            Clear place
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs text-white/40">Focus kind</span>
          <select
            value={draftPlace.focusKind ?? ''}
            onChange={(event) => {
              const value = event.target.value
              setDraftPlace((prev) => ({
                ...prev,
                focusKind: (PRACTICE_FOCUS_KINDS as readonly string[]).includes(value)
                  ? (value as PracticeFocusKind)
                  : null,
              }))
            }}
            className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-violet-400/60"
          >
            <option value="">None</option>
            {PRACTICE_FOCUS_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {practiceFocusKindLabel(kind)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-white/40">Focus title</span>
          <input
            value={draftPlace.focusTitle}
            onChange={(event) =>
              setDraftPlace((prev) => ({ ...prev, focusTitle: event.target.value }))
            }
            placeholder={draftTitle.trim() || 'be going to'}
            className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
          />
        </label>
      </div>
      <p className="text-[11px] text-white/35">
        Focus title defaults to the sheet title on save if you leave it blank.
      </p>
    </div>
  )

  return (
    <div
      className="absolute inset-0 z-[46] flex flex-col bg-[radial-gradient(ellipse_at_top,#2b2f3d_0%,#1c1c21_60%)] text-[#f4f4f5]"
      role="region"
      aria-label="Extra practice"
    >
      <header className="flex shrink-0 flex-wrap items-center gap-2 px-5 pt-4 pb-3">
        {view !== 'list' ? (
          <button
            type="button"
            className={cn(HEADER_BTN, 'h-9 w-9 justify-center px-0')}
            onClick={() => {
              if (view === 'play') resetPlayState()
              if (view === 'draft-confirm') clearDraftConfirm()
              setView('list')
              setEditingId(null)
            }}
            aria-label="Back to sheets"
            title="Sheets"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        <h2 className="min-w-0 truncate text-sm font-medium text-white/55">{headerTitle}</h2>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <button type="button" className={HEADER_BTN} onClick={onClose}>
            <BookOpen className="h-4 w-4" aria-hidden />
            Back to book
          </button>
        </div>
      </header>

      <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6', PANEL_SCROLL)}>
        {view === 'list' ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            {hasUnitPath && hydrated && unitPathSheets.length === 0 && isPrepMode ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-8 text-center sm:px-8">
                <p className="text-lg font-semibold tracking-tight text-white">
                  This unit has no path yet
                </p>
                <p className="mx-auto mt-2 max-w-md text-sm text-white/50">
                  Draft this unit’s oral practice — vocabulary and language focuses when the
                  outline has them. Keep what you need; cut the rest.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    className="gap-1.5 bg-violet-500 text-white hover:bg-violet-400"
                    onClick={() => void startDraftFromUnit()}
                    disabled={draftBusy}
                  >
                    <Sparkles className="h-4 w-4" aria-hidden />
                    {draftBusy ? 'Drafting…' : 'Draft from unit'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="gap-1.5 border-white/15 bg-transparent text-white hover:bg-white/10"
                    onClick={startNew}
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                    New
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-white/50">
                  {!hydrated
                    ? 'Loading sheets…'
                    : hasUnitPath
                      ? unitPathSheets.length === 0
                        ? 'No practice for this unit yet.'
                        : `${unitTitle?.trim() || 'This unit'} · ${unitPathSheets.length} focus${
                            unitPathSheets.length === 1 ? '' : 'es'
                          }`
                      : flatSheets.length === 0
                        ? 'No sheets yet. Make a Choose, Fill, or Give the form sheet.'
                        : `${flatSheets.length} sheet${flatSheets.length === 1 ? '' : 's'}`}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {hasUnitPath && isPrepMode && unitPathSheets.length > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="gap-1.5 border-white/15 bg-transparent text-white hover:bg-white/10"
                      onClick={() => void startDraftFromUnit()}
                      disabled={!hydrated || draftBusy}
                    >
                      <Sparkles className="h-4 w-4" aria-hidden />
                      {draftBusy ? 'Drafting…' : 'Update path'}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    className="gap-1.5 bg-violet-500 text-white hover:bg-violet-400"
                    onClick={startNew}
                    disabled={!hydrated}
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                    New
                  </Button>
                </div>
              </div>
            )}

            <ul className="space-y-2">
              {(hasUnitPath ? unitPathSheets : flatSheets).map((sheet) => {
                const result = getResult(studentId, sheet.id)
                const summary = practiceSheetResultSummary(sheet, result)
                const still = practiceSheetStillToTryCount(sheet, result)
                const openMode = resolvePracticeSheetOpenMode(sheet)
                const shell = openMode === 'edit-shell'
                const pathDone = hasUnitPath && !shell && still === 0 && summary != null
                const rowTitle = hasUnitPath
                  ? practiceSheetWelcomeLabel(sheet)
                  : sheet.title
                const modeLabel = practiceSheetOpenModePathLabelForSheet(sheet)
                return (
                  <li
                    key={sheet.id}
                    className={cn(
                      'flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3',
                      pathDone && 'opacity-55',
                    )}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 rounded-xl text-left transition hover:bg-white/[0.04]"
                      onClick={() => openSheet(sheet)}
                    >
                      <p
                        className={cn(
                          'truncate text-base font-semibold',
                          pathDone ? 'text-white/55' : 'text-white',
                        )}
                      >
                        {rowTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-white/45">
                        {hasUnitPath
                          ? shell
                            ? 'Shell · add items'
                            : `${modeLabel} · ${sheet.items.length} item${
                                sheet.items.length === 1 ? '' : 's'
                              }`
                          : `${practiceSheetTypeLabel(sheet)} · ${sheet.items.length} item${
                              sheet.items.length === 1 ? '' : 's'
                            }`}
                        {hasUnitPath
                          ? shell
                            ? null
                            : still > 0
                              ? ` · ${still} still to try`
                              : pathDone
                                ? ' · Done'
                                : null
                          : ` · ${practiceSheetPlaceLabel(sheet, {
                              unitTitle:
                                sheet.bookId === bookId && sheet.unitId === unitId
                                  ? unitTitle
                                  : null,
                              lessonTitle:
                                sheet.bookId === bookId &&
                                sheet.unitId === unitId &&
                                sheet.lessonId &&
                                sheet.lessonId === lessonId
                                  ? lessonTitle
                                  : null,
                            })}`}
                        {!hasUnitPath && summary
                          ? ` · ${summary.correctCount} of ${summary.total} right`
                          : null}
                        {hasUnitPath &&
                        !shell &&
                        sheet.title.trim() !== practiceSheetFocusTitle(sheet)
                          ? ` · ${sheet.title}`
                          : null}
                      </p>
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        className="gap-1.5 border-white/15 bg-transparent text-white hover:bg-white/10"
                        onClick={() => openSheet(sheet)}
                      >
                        {shell ? (
                          <Pencil className="h-4 w-4" aria-hidden />
                        ) : (
                          <Play className="h-4 w-4" aria-hidden />
                        )}
                        {shell ? 'Edit' : 'Open'}
                      </Button>
                      {!shell ? (
                        <Button
                          type="button"
                          variant="ghost"
                          className="gap-1.5 text-white/70 hover:bg-white/10 hover:text-white"
                          onClick={() => startEdit(sheet)}
                        >
                          <Pencil className="h-4 w-4" aria-hidden />
                          Edit
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-9 w-9 p-0 text-white/45 hover:bg-rose-500/20 hover:text-rose-200"
                        onClick={() => removeSheet(sheet.id)}
                        aria-label={`Delete ${sheet.title}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>

            {hasUnitPath && otherSheets.length > 0 ? (
              <div className="mt-2 rounded-2xl border border-white/10 bg-white/[0.03]">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm text-white/55 hover:text-white/80"
                  onClick={() => setOtherOpen((open) => !open)}
                  aria-expanded={otherOpen}
                >
                  <span>
                    Other sheets · {otherSheets.length}
                  </span>
                  <span className="text-xs text-white/40">{otherOpen ? 'Hide' : 'Show'}</span>
                </button>
                {otherOpen ? (
                  <ul className="space-y-2 border-t border-white/10 px-3 pb-3 pt-2">
                    {otherSheets.map((sheet) => {
                      const summary = practiceSheetResultSummary(
                        sheet,
                        getResult(studentId, sheet.id),
                      )
                      return (
                        <li
                          key={sheet.id}
                          className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-white">{sheet.title}</p>
                            <p className="mt-0.5 text-[11px] text-white/40">
                              {practiceSheetTypeLabel(sheet)} ·{' '}
                              {practiceSheetPlaceLabel(sheet)}
                              {summary
                                ? ` · ${summary.correctCount} of ${summary.total} right`
                                : null}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="border-white/15 bg-transparent text-white hover:bg-white/10"
                              onClick={() => openSheet(sheet)}
                            >
                              Open
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-white/60 hover:bg-white/10 hover:text-white"
                              onClick={() => startEdit(sheet)}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-white/40 hover:bg-rose-500/20 hover:text-rose-200"
                              onClick={() => removeSheet(sheet.id)}
                              aria-label={`Delete ${sheet.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden />
                            </Button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {view === 'draft-confirm' ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            <p className="text-sm text-white/50">
              {unitPathSheets.length > 0
                ? 'Add missing focuses from this unit’s outline (filled from lesson frames when available).'
                : 'Keep what you want from this unit’s outline (filled from lesson frames when available).'}
            </p>
            <ul className="space-y-2">
              {draftProposals.map((sheet) => {
                const kept = draftKeepById[sheet.id] !== false
                const kind = practiceFocusKindLabel(sheet.focusKind) ?? 'Focus'
                const focus = practiceSheetFocusTitle(sheet)
                return (
                  <li key={sheet.id}>
                    <label
                      className={cn(
                        'flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 transition',
                        kept
                          ? 'border-violet-400/40 bg-violet-500/10'
                          : 'border-white/10 bg-white/5 opacity-60',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={kept}
                        onChange={(event) =>
                          setDraftKeepById((prev) => ({
                            ...prev,
                            [sheet.id]: event.target.checked,
                          }))
                        }
                        className="mt-1 h-4 w-4 shrink-0 rounded border-white/30 bg-black/30 text-violet-500"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-semibold text-white">
                          {kind} · {focus}
                        </span>
                        <span className="mt-0.5 block text-xs text-white/45">
                          {draftProposalSubtitle(sheet)}
                        </span>
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                className="gap-1.5 bg-violet-500 text-white hover:bg-violet-400"
                onClick={confirmDraftFromUnit}
                disabled={draftSelectedCount === 0}
              >
                <Check className="h-4 w-4" aria-hidden />
                Add selected
                {draftSelectedCount > 0 ? ` (${draftSelectedCount})` : ''}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="text-white/60 hover:bg-white/10 hover:text-white"
                onClick={() => {
                  clearDraftConfirm()
                  setView('list')
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        {view === 'pick-type' ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
            <p className="text-sm text-white/50">What kind of sheet?</p>
            <button
              type="button"
              className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-left transition hover:border-violet-400/40 hover:bg-violet-500/10"
              onClick={() => startNewOfType(PRACTICE_SHEET_TYPE_CHOOSE)}
            >
              <p className="text-base font-semibold text-white">Choose the answer</p>
              <p className="mt-1 text-sm text-white/45">Prompt with two to four choices. Tap what they said, then Check.</p>
            </button>
            <button
              type="button"
              className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-left transition hover:border-violet-400/40 hover:bg-violet-500/10"
              onClick={() => startNewOfType(PRACTICE_SHEET_TYPE_FILL)}
            >
              <p className="text-base font-semibold text-white">Fill the gap</p>
              <p className="mt-1 text-sm text-white/45">
                Sentences with {PRACTICE_FILL_BLANK}. Answers become the shared word bank.
              </p>
            </button>
            <button
              type="button"
              className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-left transition hover:border-violet-400/40 hover:bg-violet-500/10"
              onClick={() => startNewOfType(PRACTICE_SHEET_TYPE_GIVE)}
            >
              <p className="text-base font-semibold text-white">Give the form</p>
              <p className="mt-1 text-sm text-white/45">
                Cue and form (go → past). They say it; you tap Right or Again.
              </p>
            </button>
          </div>
        ) : null}

        {view === 'edit' && draftType === PRACTICE_SHEET_TYPE_CHOOSE ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/45">Title</span>
              <input
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                placeholder="Past simple"
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2.5 text-base text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
              />
            </label>
            {placeFocusFields}

            <div className="space-y-4">
              {chooseDraftItems.map((item, itemIndex) => (
                <div key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/45">
                      Item {itemIndex + 1}
                    </p>
                    {chooseDraftItems.length > 1 ? (
                      <button
                        type="button"
                        className="text-xs text-white/40 hover:text-rose-200"
                        onClick={() =>
                          setChooseDraftItems((prev) => prev.filter((entry) => entry.id !== item.id))
                        }
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                  <label className="block">
                    <span className="sr-only">Prompt</span>
                    <textarea
                      value={item.prompt}
                      onChange={(event) => updateChooseItem(item.id, { prompt: event.target.value })}
                      placeholder="She ___ to school yesterday."
                      rows={2}
                      className="w-full resize-y rounded-xl border border-white/15 bg-black/20 px-3 py-2.5 text-base text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
                    />
                  </label>
                  <div className="mt-3 space-y-2">
                    {item.choices.map((choice, choiceIndex) => (
                      <div key={`${item.id}-c-${choiceIndex}`} className="flex items-center gap-2">
                        <button
                          type="button"
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors',
                            item.correctIndex === choiceIndex
                              ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                              : 'border-white/20 bg-white/5 text-white/55 hover:border-white/35',
                          )}
                          onClick={() => updateChooseItem(item.id, { correctIndex: choiceIndex })}
                          aria-label={`Mark choice ${String.fromCharCode(65 + choiceIndex)} as correct`}
                          title="Mark as correct"
                        >
                          {String.fromCharCode(65 + choiceIndex)}
                        </button>
                        <input
                          value={choice}
                          onChange={(event) => updateChooseChoice(item.id, choiceIndex, event.target.value)}
                          placeholder={choiceIndex < 2 ? `Choice ${choiceIndex + 1}` : 'Optional choice'}
                          className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
                        />
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-white/35">
                    Tap the letter to mark the correct answer. Fill at least two choices.
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="gap-1.5 border-white/15 bg-transparent text-white hover:bg-white/10"
                onClick={() => setChooseDraftItems((prev) => [...prev, emptyChooseDraftItem()])}
              >
                <Plus className="h-4 w-4" aria-hidden />
                Add item
              </Button>
              <Button
                type="button"
                className="ml-auto gap-1.5 bg-violet-500 text-white hover:bg-violet-400"
                onClick={saveDraft}
              >
                <Check className="h-4 w-4" aria-hidden />
                Save
              </Button>
            </div>
          </div>
        ) : null}

        {view === 'edit' && draftType === PRACTICE_SHEET_TYPE_FILL ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/45">Title</span>
              <input
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                placeholder="Past simple"
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2.5 text-base text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
              />
            </label>
            {placeFocusFields}

            <div className="space-y-4">
              {fillDraftItems.map((item, itemIndex) => (
                <div key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/45">
                      Item {itemIndex + 1}
                    </p>
                    {fillDraftItems.length > 1 ? (
                      <button
                        type="button"
                        className="text-xs text-white/40 hover:text-rose-200"
                        onClick={() =>
                          setFillDraftItems((prev) => prev.filter((entry) => entry.id !== item.id))
                        }
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                  <label className="block">
                    <span className="text-xs text-white/40">Sentence</span>
                    <textarea
                      value={item.prompt}
                      onChange={(event) => updateFillItem(item.id, { prompt: event.target.value })}
                      placeholder={`Yesterday she ${PRACTICE_FILL_BLANK} to school.`}
                      rows={2}
                      className="mt-1.5 w-full resize-y rounded-xl border border-white/15 bg-black/20 px-3 py-2.5 text-base text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
                    />
                  </label>
                  <label className="mt-3 block">
                    <span className="text-xs text-white/40">Answer</span>
                    <input
                      value={item.answer}
                      onChange={(event) => updateFillItem(item.id, { answer: event.target.value })}
                      placeholder="went"
                      className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
                    />
                  </label>
                  <p className="mt-2 text-[11px] text-white/35">
                    Put exactly one {PRACTICE_FILL_BLANK} in the sentence.
                  </p>
                </div>
              ))}
            </div>

            {fillBankPreview.length > 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-white/40">Word bank</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {fillBankPreview.map((word) => (
                    <span
                      key={word}
                      className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-sm text-white/80"
                    >
                      {word}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="gap-1.5 border-white/15 bg-transparent text-white hover:bg-white/10"
                onClick={() => setFillDraftItems((prev) => [...prev, emptyFillDraftItem()])}
              >
                <Plus className="h-4 w-4" aria-hidden />
                Add item
              </Button>
              <Button
                type="button"
                className="ml-auto gap-1.5 bg-violet-500 text-white hover:bg-violet-400"
                onClick={saveDraft}
              >
                <Check className="h-4 w-4" aria-hidden />
                Save
              </Button>
            </div>
          </div>
        ) : null}

        {view === 'edit' && draftType === PRACTICE_SHEET_TYPE_GIVE ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/45">Title</span>
              <input
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                placeholder="Irregular past"
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2.5 text-base text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
              />
            </label>
            {placeFocusFields}

            <div className="space-y-4">
              {giveDraftItems.map((item, itemIndex) => (
                <div key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/45">
                      Item {itemIndex + 1}
                    </p>
                    {giveDraftItems.length > 1 ? (
                      <button
                        type="button"
                        className="text-xs text-white/40 hover:text-rose-200"
                        onClick={() =>
                          setGiveDraftItems((prev) => prev.filter((entry) => entry.id !== item.id))
                        }
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="block">
                      <span className="text-xs text-white/40">Cue</span>
                      <input
                        value={item.cue}
                        onChange={(event) => updateGiveItem(item.id, { cue: event.target.value })}
                        placeholder="go"
                        className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs text-white/40">Form</span>
                      <input
                        value={item.form}
                        onChange={(event) => updateGiveItem(item.id, { form: event.target.value })}
                        placeholder="past"
                        className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs text-white/40">Answer</span>
                      <input
                        value={item.answer}
                        onChange={(event) => updateGiveItem(item.id, { answer: event.target.value })}
                        placeholder="went"
                        className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-violet-400/60"
                      />
                    </label>
                  </div>
                  <p className="mt-2 text-[11px] text-white/35">
                    They see the cue and form. Answer stays hidden until you mark Right or Again.
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="gap-1.5 border-white/15 bg-transparent text-white hover:bg-white/10"
                onClick={() => setGiveDraftItems((prev) => [...prev, emptyGiveDraftItem()])}
              >
                <Plus className="h-4 w-4" aria-hidden />
                Add item
              </Button>
              <Button
                type="button"
                className="ml-auto gap-1.5 bg-violet-500 text-white hover:bg-violet-400"
                onClick={saveDraft}
              >
                <Check className="h-4 w-4" aria-hidden />
                Save
              </Button>
            </div>
          </div>
        ) : null}

        {view === 'play' && playSheet && isPracticeChooseSheet(playSheet) ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <p className="text-sm text-white/50">
              Choose the answer · {playSheet.items.length} item{playSheet.items.length === 1 ? '' : 's'}
              {checked && grade ? ` · ${grade.correctCount} of ${playSheet.items.length} right` : null}
            </p>

            <ol className="space-y-5">
              {playSheet.items.map((item, index) => {
                const pick = chooseSelections[item.id] ?? null
                return (
                  <li key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/40">
                      {index + 1}
                    </p>
                    <p className="mt-2 text-xl font-semibold leading-snug tracking-tight text-white sm:text-2xl">
                      {item.prompt}
                    </p>
                    <div className="mt-4 space-y-2.5">
                      {item.choices.map((choice, choiceIndex) => {
                        const selected = pick === choiceIndex
                        const isCorrect = choiceIndex === item.correctIndex
                        const wrongPick = checked && selected && !isCorrect
                        return (
                          <button
                            key={`${item.id}-${choiceIndex}`}
                            type="button"
                            disabled={checked}
                            className={cn(
                              'flex w-full items-start gap-3 rounded-2xl border px-4 py-3.5 text-left transition',
                              choiceTone({
                                checked,
                                isCorrect: checked && isCorrect,
                                wrongPick,
                                selected,
                              }),
                            )}
                            onClick={() => {
                              if (checked) return
                              setChooseSelections((prev) => ({ ...prev, [item.id]: choiceIndex }))
                            }}
                          >
                            <span
                              className={cn(
                                'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                                checked && isCorrect
                                  ? 'border-emerald-300/50 bg-emerald-500/20 text-emerald-100'
                                  : wrongPick
                                    ? 'border-rose-300/50 bg-rose-500/20 text-rose-100'
                                    : selected
                                      ? 'border-violet-300/50 bg-violet-500/25 text-white'
                                      : 'border-white/20 bg-white/5 text-white/60',
                              )}
                            >
                              {String.fromCharCode(65 + choiceIndex)}
                            </span>
                            <span className="min-w-0 flex-1 text-base leading-relaxed sm:text-lg">
                              {choice}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </li>
                )
              })}
            </ol>

            <div className="flex flex-wrap items-center gap-2 pb-2">
              {checked ? (
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5 border-white/15 bg-transparent text-white hover:bg-white/10"
                  onClick={onTryAgain}
                >
                  Try again
                </Button>
              ) : (
                <Button
                  type="button"
                  className="gap-1.5 bg-violet-500 text-white hover:bg-violet-400"
                  onClick={onCheck}
                >
                  <Check className="h-4 w-4" aria-hidden />
                  Check
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                className="ml-auto text-white/60 hover:bg-white/10 hover:text-white"
                onClick={onClose}
              >
                Close
              </Button>
            </div>
          </div>
        ) : null}

        {view === 'play' && playSheet && isPracticeFillSheet(playSheet) ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <p className="text-sm text-white/50">
              Fill the gap · {playSheet.items.length} item{playSheet.items.length === 1 ? '' : 's'}
              {checked && grade ? ` · ${grade.correctCount} of ${playSheet.items.length} right` : null}
            </p>

            <ol className="space-y-5">
              {playSheet.items.map((item, index) => {
                const pick = fillSelections[item.id] ?? null
                const hit = checked ? (grade?.byItem[item.id] ?? null) : null
                const parts = splitPracticeFillPrompt(item.prompt)
                const focused = focusedBlankId === item.id
                return (
                  <li key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/40">
                      {index + 1}
                    </p>
                    <p className="mt-2 text-xl font-semibold leading-snug tracking-tight text-white sm:text-2xl">
                      {parts.map((part, partIndex) => {
                        if (part.type === 'text') {
                          return <span key={`${item.id}-t-${partIndex}`}>{part.value}</span>
                        }
                        return (
                          <button
                            key={`${item.id}-b-${partIndex}`}
                            type="button"
                            disabled={checked}
                            className={cn(
                              'mx-1 inline-flex min-w-[4.5rem] items-center justify-center rounded-xl border px-3 py-1 align-baseline text-lg font-semibold transition',
                              blankTone({
                                checked,
                                hit,
                                selected: Boolean(pick),
                                focused,
                                filled: Boolean(pick),
                              }),
                            )}
                            onClick={() => {
                              if (checked) return
                              if (focused && pick) {
                                setFillSelections((prev) => ({ ...prev, [item.id]: null }))
                                setFocusedBlankId(item.id)
                                return
                              }
                              setFocusedBlankId(item.id)
                            }}
                            aria-label={pick ? `Blank: ${pick}. Tap to clear or change.` : 'Empty blank. Tap to focus.'}
                          >
                            {pick ?? PRACTICE_FILL_BLANK}
                          </button>
                        )
                      })}
                    </p>
                    {checked && hit === false ? (
                      <p className="mt-3 text-sm text-emerald-200/80">
                        Answer: <span className="font-semibold text-emerald-100">{item.answer}</span>
                      </p>
                    ) : null}
                  </li>
                )
              })}
            </ol>

            {!checked ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-white/40">Word bank</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {playFillBank.map((word) => {
                    const usedCount = playSheet.items.filter(
                      (item) =>
                        typeof fillSelections[item.id] === 'string' &&
                        (fillSelections[item.id] as string).toLowerCase() === word.toLowerCase(),
                    ).length
                    const availableCount = playSheet.items.filter(
                      (item) => item.answer.toLowerCase() === word.toLowerCase(),
                    ).length
                    const exhausted = usedCount >= availableCount
                    return (
                      <button
                        key={word}
                        type="button"
                        disabled={exhausted}
                        className={cn(
                          'rounded-full border px-3.5 py-1.5 text-sm font-medium transition',
                          exhausted
                            ? 'border-white/10 bg-white/5 text-white/30'
                            : 'border-white/20 bg-white/10 text-white hover:border-violet-400/50 hover:bg-violet-500/20',
                        )}
                        onClick={() => placeBankWord(word)}
                      >
                        {word}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-3 text-[11px] text-white/35">
                  Tap a blank, then a word. Tap a filled blank again to clear it.
                </p>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pb-2">
              {checked ? (
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5 border-white/15 bg-transparent text-white hover:bg-white/10"
                  onClick={onTryAgain}
                >
                  Try again
                </Button>
              ) : (
                <Button
                  type="button"
                  className="gap-1.5 bg-violet-500 text-white hover:bg-violet-400"
                  onClick={onCheck}
                >
                  <Check className="h-4 w-4" aria-hidden />
                  Check
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                className="ml-auto text-white/60 hover:bg-white/10 hover:text-white"
                onClick={onClose}
              >
                Close
              </Button>
            </div>
          </div>
        ) : null}

        {view === 'play' && playSheet && isPracticeVocabularyDiceSheet(playSheet) && diceBoard ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-white/50">
                Dice · {diceStillToTry} still to try
                {diceBoards.length > 1
                  ? ` · Board ${Math.min(diceBoardIndex, diceBoards.length - 1) + 1} of ${diceBoards.length}`
                  : null}
              </p>
              {diceBoards.length > 1 ? (
                <div className="flex flex-wrap gap-1.5">
                  {diceBoards.map((_, index) => (
                    <Button
                      key={`dice-board-${index}`}
                      type="button"
                      size="sm"
                      variant={index === diceBoardIndex ? 'default' : 'outline'}
                      className={cn(
                        index === diceBoardIndex
                          ? 'bg-violet-500 text-white hover:bg-violet-400'
                          : 'border-white/15 bg-transparent text-white hover:bg-white/10',
                      )}
                      onClick={() => {
                        setDiceBoardIndex(index)
                        setDiceRoll(null)
                      }}
                    >
                      Board {index + 1}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>

            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {diceBoard.words.map((entry) => {
                const mark = giveMarks[entry.itemId] ?? null
                const rolled = diceRoll?.itemIds.includes(entry.itemId) ?? false
                return (
                  <li
                    key={entry.itemId}
                    className={cn(
                      'rounded-2xl border px-3 py-4 text-center',
                      rolled
                        ? 'border-violet-400/50 bg-violet-500/20'
                        : mark === 'hit'
                          ? 'border-white/10 bg-white/[0.03] opacity-50'
                          : mark === 'miss'
                            ? 'border-rose-400/30 bg-rose-500/10'
                            : 'border-white/10 bg-white/[0.04]',
                    )}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/40">
                      {entry.indexOnBoard}
                    </p>
                    <p
                      className={cn(
                        'mt-1 text-lg font-semibold tracking-tight sm:text-xl',
                        mark === 'hit' ? 'text-white/50' : 'text-white',
                      )}
                    >
                      {entry.word}
                    </p>
                  </li>
                )
              })}
            </ul>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-full border border-white/15 p-0.5">
                <button
                  type="button"
                  className={cn(
                    'rounded-full px-3 py-1.5 text-sm font-medium transition',
                    diceCount === 1
                      ? 'bg-violet-500 text-white'
                      : 'text-white/55 hover:text-white',
                  )}
                  onClick={() => setDiceCount(1)}
                >
                  1 die
                </button>
                <button
                  type="button"
                  className={cn(
                    'rounded-full px-3 py-1.5 text-sm font-medium transition',
                    diceCount === 2
                      ? 'bg-violet-500 text-white'
                      : 'text-white/55 hover:text-white',
                  )}
                  onClick={() => setDiceCount(2)}
                >
                  2 dice
                </button>
              </div>
              <Button
                type="button"
                className="gap-1.5 bg-violet-500 text-white hover:bg-violet-400"
                onClick={onDiceRoll}
              >
                Roll
              </Button>
            </div>

            {diceRoll ? (
              <div className="rounded-2xl border border-violet-400/35 bg-violet-500/10 px-4 py-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-violet-200/70">
                  Use in a sentence
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  {diceRoll.words.join(' · ')}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    className="gap-1.5 bg-emerald-500 text-white hover:bg-emerald-400"
                    onClick={() => onDiceMark('hit')}
                  >
                    Used it
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="gap-1.5 border-rose-400/40 bg-transparent text-rose-100 hover:bg-rose-500/20"
                    onClick={() => onDiceMark('miss')}
                  >
                    Again
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pb-2">
              {givePlaySummary && givePlaySummary.markedCount > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5 border-white/15 bg-transparent text-white hover:bg-white/10"
                  onClick={onTryAgain}
                >
                  Try again
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                className="ml-auto text-white/60 hover:bg-white/10 hover:text-white"
                onClick={onClose}
              >
                Close
              </Button>
            </div>
          </div>
        ) : null}

        {view === 'play' &&
        playSheet &&
        isPracticeGiveSheet(playSheet) &&
        !isPracticeVocabularyDiceSheet(playSheet) ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <p className="text-sm text-white/50">
              {practiceGivePlayHeader(playSheet)} · {playSheet.items.length} item
              {playSheet.items.length === 1 ? '' : 's'}
              {givePlaySummary && givePlaySummary.markedCount > 0
                ? ` · ${givePlaySummary.correctCount} of ${givePlaySummary.markedCount} right`
                : null}
              {givePlaySummary?.allMarked ? ' · done' : null}
            </p>

            <ol className="space-y-4">
              {playSheet.items.map((item, index) => {
                const mark = giveMarks[item.id] ?? null
                const marked = mark === 'hit' || mark === 'miss'
                return (
                  <li
                    key={item.id}
                    className={cn(
                      'rounded-2xl border p-4 sm:p-5',
                      mark === 'hit'
                        ? 'border-emerald-400/40 bg-emerald-500/10'
                        : mark === 'miss'
                          ? 'border-rose-400/40 bg-rose-500/10'
                          : 'border-white/10 bg-white/[0.04]',
                    )}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/40">
                      {index + 1}
                    </p>
                    <p className="mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                      <span>{item.cue}</span>
                      <span className="mx-2 text-white/35">→</span>
                      <span className="text-violet-200">{item.form}</span>
                    </p>
                    {marked ? (
                      <p
                        className={cn(
                          'mt-3 text-sm',
                          mark === 'hit' ? 'text-emerald-200/90' : 'text-rose-200/90',
                        )}
                      >
                        {mark === 'hit' ? 'Right' : 'Again'} ·{' '}
                        <span className="font-semibold text-white">{item.answer}</span>
                      </p>
                    ) : (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          className="gap-1.5 bg-emerald-500 text-white hover:bg-emerald-400"
                          onClick={() => onGiveMark(item.id, 'hit')}
                        >
                          Right
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="gap-1.5 border-rose-400/40 bg-transparent text-rose-100 hover:bg-rose-500/20"
                          onClick={() => onGiveMark(item.id, 'miss')}
                        >
                          Again
                        </Button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>

            <div className="flex flex-wrap items-center gap-2 pb-2">
              {givePlaySummary && givePlaySummary.markedCount > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5 border-white/15 bg-transparent text-white hover:bg-white/10"
                  onClick={onTryAgain}
                >
                  Try again
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                className="ml-auto text-white/60 hover:bg-white/10 hover:text-white"
                onClick={onClose}
              >
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
