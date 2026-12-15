/**
 * Draft Extra practice as a short oral-drill menu for the unit:
 * vocabulary, grammar, phonics, comprehension — not the full TOC.
 * Resolves focuses from structureTag or part title (many outlines omit tags).
 * Fills vocabulary / comprehension from lesson frames when fuel exists.
 */

import type { LessonFrameRecord } from '@/lib/books/lesson-frame'
import { inferStructureTagFromTitle } from '@/lib/books/part-structure-tag'
import type { BookLessonPartTag, BookLessonRecord } from '@/lib/books/types'
import {
  PRACTICE_SHELL_FORM,
  buildPracticeGiveSheetFromDraft,
  createPracticeItemId,
  isPracticeSheetShell,
  practiceFocusKindLabel,
  sheetsForUnit,
  type PracticeFocusKind,
  type PracticeSheet,
} from '@/lib/practice-sheets/types'

const MAX_VOCAB_ITEMS = 10
const MIN_VOCAB_WORDS = 2

/** Only these part tags become path focuses. */
const TAG_TO_FOCUS: Partial<Record<BookLessonPartTag, PracticeFocusKind>> = {
  phonics: 'phonics',
  vocabulary_in_context: 'vocabulary',
  vocabulary_background: 'vocabulary',
  comprehension: 'comprehension',
  grammar: 'grammar',
}

const GENERIC_PART_TITLES = new Set([
  'comprehension',
  'vocabulary',
  'vocab',
  'grammar',
  'phonics',
  'words to know',
])

export type DraftFromUnitPart = {
  id: string
  title: string
  structureTag?: BookLessonPartTag | string | null
}

export type DraftFromUnitLesson = Pick<BookLessonRecord, 'id' | 'title'> & {
  parts?: readonly DraftFromUnitPart[] | null
}

export type DraftFromUnitInput = {
  bookId: string
  unitId: string
  lessons: readonly DraftFromUnitLesson[]
  existingSheets: readonly PracticeSheet[]
  frames?: readonly LessonFrameRecord[]
  now?: string
}

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function focusKindFromTag(tag: unknown): PracticeFocusKind | null {
  if (typeof tag !== 'string') return null
  return TAG_TO_FOCUS[tag as BookLessonPartTag] ?? null
}

/**
 * Oral-drill focus from stored tag and/or part title.
 * Titles matter: Workshop TOC often has "Vocabulary" with no structureTag.
 * "Grammar/Write to …" counts as grammar for Extra practice (not writing).
 * Do not use part-order templates — index 0 would mis-label stories as vocab.
 */
function focusKindFromPart(part: DraftFromUnitPart): PracticeFocusKind | null {
  const title = clean(part.title)
  const lower = title.toLowerCase()

  if (/\bgrammar\b/.test(lower)) return 'grammar'
  if (/\bphonics\b/.test(lower)) return 'phonics'
  if (/\bcomprehension\b/.test(lower)) return 'comprehension'
  if (/\bvocabulary\s*strategy\b|\bvocab\s*strategy\b/.test(lower)) return null
  if (
    /^(vocabulary|vocab)\b/.test(lower) ||
    /\bvocabulary in context\b/.test(lower) ||
    /\bwords to know\b/.test(lower) ||
    /\btarget vocabulary\b/.test(lower)
  ) {
    return 'vocabulary'
  }

  const fromStored = focusKindFromTag(part.structureTag)
  if (fromStored) return fromStored

  // Title-only infer — never position templates (stories at index 0 ≠ vocab).
  return focusKindFromTag(inferStructureTagFromTitle(part.title || ''))
}

/** True when the unit has at least one lesson in its outline. */
export function unitHasLessonOutline(lessons: readonly DraftFromUnitLesson[]): boolean {
  return lessons.some((lesson) => clean(lesson.id).length > 0)
}

/** @deprecated Prefer unitHasLessonOutline. */
export function unitHasPracticeWorthyParts(lessons: readonly DraftFromUnitLesson[]): boolean {
  return unitHasLessonOutline(lessons)
}

function findExistingAtPlace(
  existing: readonly PracticeSheet[],
  bookId: string,
  unitId: string,
  lessonId: string,
  partId: string,
  focusKind: PracticeFocusKind | null,
): PracticeSheet | null {
  return (
    existing.find(
      (sheet) =>
        sheet.bookId === bookId &&
        sheet.unitId === unitId &&
        sheet.lessonId === lessonId &&
        (sheet.partId ?? '') === partId &&
        (sheet.focusKind ?? null) === focusKind,
    ) ?? null
  )
}

function lessonHasFocusKind(
  sheets: readonly PracticeSheet[],
  bookId: string,
  unitId: string,
  lessonId: string,
  focusKind: PracticeFocusKind,
): boolean {
  return sheets.some(
    (sheet) =>
      sheet.bookId === bookId &&
      sheet.unitId === unitId &&
      sheet.lessonId === lessonId &&
      sheet.focusKind === focusKind,
  )
}

function frameForLesson(
  frames: readonly LessonFrameRecord[],
  bookId: string,
  unitId: string,
  lessonId: string,
): LessonFrameRecord | null {
  return (
    frames.find(
      (frame) =>
        frame.bookId === bookId && frame.unitId === unitId && frame.lessonId === lessonId,
    ) ?? null
  )
}

function uniqueWords(words: readonly string[], cap: number): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of words) {
    const word = clean(raw)
    if (!word) continue
    const key = word.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(word)
    if (out.length >= cap) break
  }
  return out
}

function isGenericPartTitle(title: string): boolean {
  return GENERIC_PART_TITLES.has(title.toLowerCase())
}

type DraftGiveItem = {
  id: string
  cue: string
  form: string
  answer: string
}

function buildItemsForFocus(
  focusKind: PracticeFocusKind | null,
  focusTitle: string,
  frame: LessonFrameRecord | null,
): { items: DraftGiveItem[]; focusTitle: string; filled: boolean } {
  if (focusKind === 'vocabulary') {
    const words = uniqueWords(frame?.targetVocabulary ?? [], MAX_VOCAB_ITEMS)
    if (words.length >= MIN_VOCAB_WORDS) {
      return {
        focusTitle,
        filled: true,
        items: words.map((word) => ({
          id: createPracticeItemId(),
          cue: word,
          form: 'use',
          answer: word,
        })),
      }
    }
  }

  if (focusKind === 'comprehension') {
    const skill = clean(frame?.comprehensionSkill || '')
    if (skill) {
      const title = isGenericPartTitle(focusTitle) ? skill : focusTitle
      return {
        focusTitle: title,
        filled: true,
        items: [
          {
            id: createPracticeItemId(),
            cue: skill,
            form: 'practise',
            answer: skill,
          },
        ],
      }
    }
  }

  return {
    focusTitle,
    filled: false,
    items: [
      {
        id: createPracticeItemId(),
        cue: focusTitle,
        form: PRACTICE_SHELL_FORM,
        answer: focusTitle,
      },
    ],
  }
}

function tryProposeSheet(args: {
  bookId: string
  unitId: string
  lessonId: string
  partId: string | null
  focusKind: PracticeFocusKind | null
  focusTitle: string
  frame: LessonFrameRecord | null
  existingOnUnit: readonly PracticeSheet[]
  now: string
}): PracticeSheet | null {
  const partKey = args.partId ?? ''
  const existing = findExistingAtPlace(
    args.existingOnUnit,
    args.bookId,
    args.unitId,
    args.lessonId,
    partKey,
    args.focusKind,
  )
  if (existing && !isPracticeSheetShell(existing)) return null

  const built = buildItemsForFocus(args.focusKind, args.focusTitle, args.frame)
  if (existing && isPracticeSheetShell(existing) && !built.filled) return null

  return buildPracticeGiveSheetFromDraft(
    {
      title: built.focusTitle,
      bookId: args.bookId,
      unitId: args.unitId,
      lessonId: args.lessonId,
      partId: args.partId,
      focusKind: args.focusKind,
      focusTitle: built.focusTitle,
      items: built.items,
    },
    {
      now: args.now,
      id: existing?.id,
      createdAt: existing?.createdAt,
    },
  )
}

/** Confirm-row subtitle for a draft proposal. */
export function draftProposalSubtitle(sheet: PracticeSheet): string {
  if (isPracticeSheetShell(sheet)) return 'Shell'
  if (sheet.focusKind === 'vocabulary') {
    const n = sheet.items.length
    return n === 1 ? '1 word' : `${n} words`
  }
  if (sheet.focusKind === 'comprehension') return '1 skill'
  const n = sheet.items.length
  return n === 1 ? '1 item' : `${n} items`
}

/**
 * Build saveable Give sheets for oral-drill focuses only.
 * Frame vocab fills a lesson-level vocabulary row when no vocab part exists.
 * Upgrades shells when fuel appears; never overwrites filled sheets.
 */
export function draftPracticeSheetsFromUnit(input: DraftFromUnitInput): PracticeSheet[] {
  const bookId = clean(input.bookId)
  const unitId = clean(input.unitId)
  if (!bookId || !unitId) return []

  const frames = (input.frames ?? []).filter(
    (frame) => frame.bookId === bookId && frame.unitId === unitId,
  )
  const existingOnUnit = sheetsForUnit(input.existingSheets, bookId, unitId)
  const now = input.now ?? new Date().toISOString()
  const out: PracticeSheet[] = []

  for (const lesson of input.lessons) {
    const lessonId = clean(lesson.id)
    if (!lessonId) continue
    const lessonTitle = clean(lesson.title) || 'Lesson'
    const parts = Array.isArray(lesson.parts) ? lesson.parts : []
    const frame = frameForLesson(frames, bookId, unitId, lessonId)

    let proposedVocab = false
    for (const part of parts) {
      const partId = clean(part.id)
      if (!partId) continue
      const focusKind = focusKindFromPart(part)
      if (!focusKind) continue

      const kindLabel = practiceFocusKindLabel(focusKind) || 'Practice'
      const focusTitle = clean(part.title) || kindLabel

      const sheet = tryProposeSheet({
        bookId,
        unitId,
        lessonId,
        partId,
        focusKind,
        focusTitle,
        frame,
        existingOnUnit,
        now,
      })
      if (sheet) {
        out.push(sheet)
        if (focusKind === 'vocabulary') proposedVocab = true
      }
    }

    const alreadyHasVocab =
      proposedVocab ||
      lessonHasFocusKind(existingOnUnit, bookId, unitId, lessonId, 'vocabulary') ||
      out.some(
        (sheet) =>
          sheet.lessonId === lessonId && sheet.focusKind === 'vocabulary',
      )

    // Literature weeks often have only stories — still offer a vocab drill shell.
    if (!alreadyHasVocab) {
      const sheet = tryProposeSheet({
        bookId,
        unitId,
        lessonId,
        partId: null,
        focusKind: 'vocabulary',
        focusTitle: lessonTitle || 'Vocabulary',
        frame,
        existingOnUnit,
        now,
      })
      if (sheet) out.push(sheet)
    }
  }

  return out
}
