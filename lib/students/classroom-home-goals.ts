export const CLASSROOM_HOME_GOAL_KINDS = ['vocabulary', 'grammar', 'speaking', 'listening'] as const

export type ClassroomHomeGoalKind = (typeof CLASSROOM_HOME_GOAL_KINDS)[number]

export interface ClassroomHomeGoals {
  vocabulary?: string
  grammar?: string
  speaking?: string
  listening?: string
}

export const CLASSROOM_HOME_GOAL_LABELS: Record<ClassroomHomeGoalKind, string> = {
  vocabulary: 'Vocabulary',
  grammar: 'Grammar',
  speaking: 'Speaking',
  listening: 'Listening',
}

export interface ClassroomHomeGoalLine {
  kind?: ClassroomHomeGoalKind
  label?: string
  text: string
  detail?: string
}

export interface ClassroomHomeAgendaPart {
  id?: string
  title?: string | null
  kindLabel?: string | null
  skipped?: boolean
  tag?: string | null
}

export interface ClassroomHomeAgendaBlock {
  id?: string
  label?: string | null
  objective?: string | null
  activityType?: string | null
}

const GOAL_MAX = 120
const WORD_CAP = 8
const LINE_CAP = 4
const DETAIL_MAX = 80
const VOCAB_RE = /vocab|word study|words to know|word list/i
const GRAMMAR_RE = /\bgrammar\b/i

export function sanitizeClassroomHomeGoals(raw: unknown): ClassroomHomeGoals | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const src = raw as Record<string, unknown>
  const out: ClassroomHomeGoals = {}
  for (const kind of CLASSROOM_HOME_GOAL_KINDS) {
    const value = typeof src[kind] === 'string' ? src[kind].trim() : ''
    if (!value) continue
    out[kind] = value.slice(0, GOAL_MAX)
  }
  return CLASSROOM_HOME_GOAL_KINDS.some((kind) => out[kind]) ? out : undefined
}

export function classroomHomeContextLine(parts: Array<string | null | undefined>): string | null {
  const unique: string[] = []
  const seen = new Set<string>()
  for (const raw of parts) {
    const value = raw?.trim()
    if (!value) continue
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(value)
  }
  return unique.length > 0 ? unique.join(' · ') : null
}

function uniqueWords(words: string[] | null | undefined, cap = WORD_CAP): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of words ?? []) {
    const word = raw.trim()
    if (!word) continue
    const key = word.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(word)
    if (out.length >= cap) break
  }
  return out
}

function clipDetail(value: string | null | undefined): string | undefined {
  const text = value?.trim()
  if (!text) return undefined
  if (text.length <= DETAIL_MAX) return text
  return `${text.slice(0, DETAIL_MAX - 1).trimEnd()}…`
}

function blobOf(...parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

function isVocabAgendaItem(input: {
  tag?: string | null
  label?: string | null
  title?: string | null
  activityType?: string | null
}): boolean {
  const tag = input.tag?.trim() ?? ''
  if (tag === 'vocabulary_in_context' || tag === 'vocabulary_background' || tag === 'vocabulary_strategy') {
    return true
  }
  return VOCAB_RE.test(blobOf(input.label, input.title, input.activityType))
}

function isGrammarAgendaItem(input: {
  tag?: string | null
  label?: string | null
  title?: string | null
  activityType?: string | null
}): boolean {
  if (input.tag?.trim() === 'grammar') return true
  return GRAMMAR_RE.test(blobOf(input.label, input.title, input.activityType))
}

function agendaLine(input: {
  kind?: ClassroomHomeGoalKind
  label: string
  detail?: string
}): ClassroomHomeGoalLine {
  const detail = input.detail?.trim()
  return {
    ...(input.kind ? { kind: input.kind } : {}),
    label: input.label,
    text: detail || input.label,
    ...(detail ? { detail } : {}),
  }
}

/**
 * WELCOME / wrap “today” lines — only real plan content.
 * Does not dump the book’s part outline (Story, Your Turn, …).
 */
export function buildClassroomHomeLessonLines(input: {
  parts?: ClassroomHomeAgendaPart[] | null
  prepTimeBlocks?: ClassroomHomeAgendaBlock[] | null
  words?: string[] | null
  grammarTarget?: string | null
  prepPriorities?: string[] | null
  sessionGoals?: string[] | null
}): ClassroomHomeGoalLine[] {
  const words = uniqueWords(input.words)
  const grammarTarget = clipDetail(input.grammarTarget)
  const lines: ClassroomHomeGoalLine[] = []

  if (words.length > 0) {
    lines.push(
      agendaLine({
        kind: 'vocabulary',
        label: CLASSROOM_HOME_GOAL_LABELS.vocabulary,
        detail: words.join(', '),
      }),
    )
  }

  if (grammarTarget) {
    lines.push(
      agendaLine({
        kind: 'grammar',
        label: CLASSROOM_HOME_GOAL_LABELS.grammar,
        detail: grammarTarget,
      }),
    )
  }

  for (const block of input.prepTimeBlocks ?? []) {
    if (lines.length >= LINE_CAP) break
    const label = block.label?.trim()
    if (!label) continue
    const objective = clipDetail(block.objective)
    if (!objective) continue
    const vocab = isVocabAgendaItem({ label, activityType: block.activityType })
    const grammar = isGrammarAgendaItem({ label, activityType: block.activityType })
    if (vocab && words.length > 0) continue
    if (grammar && grammarTarget) continue
    lines.push(
      agendaLine({
        ...(vocab ? { kind: 'vocabulary' as const } : grammar ? { kind: 'grammar' as const } : {}),
        label,
        detail: objective,
      }),
    )
  }

  if (lines.length > 0) return lines.slice(0, LINE_CAP)

  const fallback = (input.prepPriorities?.length ? input.prepPriorities : input.sessionGoals) ?? []
  for (const raw of fallback) {
    const text = raw.trim()
    if (!text) continue
    lines.push({ text })
    if (lines.length >= LINE_CAP) break
  }
  return lines
}

/** True when WELCOME should show the Today's lesson card (real plan lines only). */
export function classroomHomeLessonHasContent(input: {
  contextLine?: string | null
  lines: ClassroomHomeGoalLine[]
}): boolean {
  return input.lines.length > 0
}
