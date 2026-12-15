export const STUDENT_AVATAR_DICEBEAR_STYLES = [
  'fun-emoji',
  'lorelei',
  'adventurer',
  'adventurer-neutral',
  'micah',
  'big-smile',
] as const

export const STUDENT_AVATAR_BACKGROUND_COLORS = [
  'fff4e6',
  'ffd5dc',
  'e0f4ff',
  'e8f5e9',
  'f3e8ff',
  'fff9c4',
  'ffe0f0',
  'e8eaf6',
  'fce4ec',
  'e0f2f1',
] as const

export type StudentAvatarDiceBearStyle = (typeof STUDENT_AVATAR_DICEBEAR_STYLES)[number]

export interface StudentAvatarDiceBearSpec {
  style: StudentAvatarDiceBearStyle
  seed: string
  backgroundColor: string
}

export function studentAvatarPublicPath(studentId: string): string {
  return `/student-avatars/${studentId}.png`
}

function hashString(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function pickFrom<T>(items: readonly T[], hash: number): T {
  return items[hash % items.length]!
}

/** Stable DiceBear look per student — same id + name always yields the same spec. */
export function buildStudentAvatarDiceBearSpec(studentId: string, name: string): StudentAvatarDiceBearSpec {
  const key = `${studentId}:${name.trim().toLowerCase()}`
  const hash = hashString(key)
  const style = pickFrom(STUDENT_AVATAR_DICEBEAR_STYLES, hash)
  const backgroundColor = pickFrom(STUDENT_AVATAR_BACKGROUND_COLORS, hash >>> 8)
  const seed = `${studentId}-${name.trim().toLowerCase().replace(/\s+/g, '-')}`
  return { style, seed, backgroundColor }
}

export function buildStudentAvatarDiceBearUrl(spec: StudentAvatarDiceBearSpec, size = 256): string {
  const params = new URLSearchParams({
    seed: spec.seed,
    size: String(size),
    backgroundColor: spec.backgroundColor,
  })
  return `https://api.dicebear.com/9.x/${spec.style}/png?${params}`
}

export function isStudentAvatarDiceBearStyle(value: string): value is StudentAvatarDiceBearStyle {
  return (STUDENT_AVATAR_DICEBEAR_STYLES as readonly string[]).includes(value)
}

export function specsEqual(a: StudentAvatarDiceBearSpec, b: StudentAvatarDiceBearSpec): boolean {
  return a.style === b.style && a.seed === b.seed && a.backgroundColor === b.backgroundColor
}

/**
 * Build a library grid for one style: student's default face first (when it matches the style),
 * then alternate seeds. `shuffleKey` changes the alternate set (Shuffle button).
 */
export function buildStudentAvatarLibraryGrid(args: {
  studentId: string
  name: string
  style: StudentAvatarDiceBearStyle
  count?: number
  shuffleKey?: number
}): StudentAvatarDiceBearSpec[] {
  const count = Math.max(1, args.count ?? 12)
  const shuffleKey = args.shuffleKey ?? 0
  const defaultSpec = buildStudentAvatarDiceBearSpec(args.studentId, args.name)
  const baseHash = hashString(`${args.studentId}:${args.style}:${shuffleKey}`)

  const results: StudentAvatarDiceBearSpec[] = []
  const seen = new Set<string>()

  const push = (spec: StudentAvatarDiceBearSpec) => {
    const key = `${spec.style}|${spec.seed}|${spec.backgroundColor}`
    if (seen.has(key)) return
    seen.add(key)
    results.push(spec)
  }

  if (defaultSpec.style === args.style) {
    push(defaultSpec)
  }

  let i = 0
  while (results.length < count && i < count * 4) {
    const h = (baseHash + i * 2654435761) >>> 0
    const backgroundColor = pickFrom(STUDENT_AVATAR_BACKGROUND_COLORS, h >>> 4)
    const seed = `${args.studentId}-${args.style}-${shuffleKey}-${i}`
    push({ style: args.style, seed, backgroundColor })
    i += 1
  }

  return results
}
