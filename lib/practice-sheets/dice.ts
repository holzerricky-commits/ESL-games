/**
 * Vocabulary dice boards for Extra practice Give sheets.
 * Progress stays hit/miss — no status ladder.
 */

import {
  isPracticeGiveSheet,
  isPracticeSheetShell,
  type PracticeGiveMarks,
  type PracticeGiveSheet,
  type PracticeSheet,
} from '@/lib/practice-sheets/types'

export const PRACTICE_DICE_BOARD_SIZE = 6

export type PracticeDiceWord = {
  itemId: string
  word: string
  /** 1-based face on this board. */
  indexOnBoard: number
}

export type PracticeDiceBoard = {
  words: PracticeDiceWord[]
}

export type PracticeDiceRollResult = {
  itemIds: string[]
  words: string[]
  faces: number[]
}

function cleanWord(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function wordFromGiveItem(cue: string, answer: string): string {
  return cleanWord(answer) || cleanWord(cue)
}

/** Give sheet placed as vocabulary with at least one usable word (not a shell). */
export function isPracticeVocabularyDiceSheet(
  sheet: PracticeSheet,
): sheet is PracticeGiveSheet {
  if (!isPracticeGiveSheet(sheet)) return false
  if (isPracticeSheetShell(sheet)) return false
  if (sheet.focusKind !== 'vocabulary') return false
  return sheet.items.some((item) => wordFromGiveItem(item.cue, item.answer).length > 0)
}

/** Split vocab Give items into boards of ≤6. */
export function practiceDiceBoards(sheet: PracticeGiveSheet): PracticeDiceBoard[] {
  const words: PracticeDiceWord[] = []
  for (const item of sheet.items) {
    const word = wordFromGiveItem(item.cue, item.answer)
    if (!word) continue
    words.push({ itemId: item.id, word, indexOnBoard: 0 })
  }
  const boards: PracticeDiceBoard[] = []
  for (let i = 0; i < words.length; i += PRACTICE_DICE_BOARD_SIZE) {
    const slice = words.slice(i, i + PRACTICE_DICE_BOARD_SIZE).map((entry, index) => ({
      ...entry,
      indexOnBoard: index + 1,
    }))
    if (slice.length > 0) boards.push({ words: slice })
  }
  return boards
}

function boardHasNonHit(board: PracticeDiceBoard, marks: PracticeGiveMarks): boolean {
  return board.words.some((entry) => marks[entry.itemId] !== 'hit')
}

/** First board that still has a non-hit word; 0 if all clear or empty. */
export function pickPracticeDiceBoardIndex(
  boards: readonly PracticeDiceBoard[],
  marks: PracticeGiveMarks,
): number {
  for (let i = 0; i < boards.length; i += 1) {
    if (boardHasNonHit(boards[i]!, marks)) return i
  }
  return 0
}

/** Roll 1…faceCount (inclusive). */
export function rollPracticeDice(
  faceCount: number,
  rng: () => number = Math.random,
): number {
  const n = Math.max(1, Math.min(PRACTICE_DICE_BOARD_SIZE, Math.floor(faceCount)))
  return Math.min(n, Math.floor(rng() * n) + 1)
}

/**
 * Map die faces to distinct board words.
 * Two dice on the same face → one word.
 */
export function resolvePracticeDiceRoll(
  board: PracticeDiceBoard,
  dieCount: 1 | 2,
  rolls: readonly number[],
): PracticeDiceRollResult | null {
  if (board.words.length === 0) return null
  const count = dieCount === 2 ? 2 : 1
  const faces = rolls.slice(0, count).map((face) => {
    const max = board.words.length
    const n = Math.floor(face)
    if (!Number.isFinite(n) || n < 1) return 1
    return Math.min(max, n)
  })
  if (faces.length < count) return null

  const seen = new Set<string>()
  const itemIds: string[] = []
  const words: string[] = []
  for (const face of faces) {
    const entry = board.words.find((w) => w.indexOnBoard === face) ?? board.words[face - 1]
    if (!entry || seen.has(entry.itemId)) continue
    seen.add(entry.itemId)
    itemIds.push(entry.itemId)
    words.push(entry.word)
  }
  if (itemIds.length === 0) return null
  return { itemIds, words, faces }
}
