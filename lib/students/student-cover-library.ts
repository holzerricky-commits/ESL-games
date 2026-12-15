export type StudentCoverPattern =
  | {
      kind: 'dots'
      color: string
      size: number
      gap: number
      opacity?: number
    }
  | {
      kind: 'polka'
      colors: readonly string[]
      size: number
      gap: number
      opacity?: number
    }
  | {
      kind: 'stripes'
      color: string
      width: number
      gap: number
      angleDeg: number
      opacity?: number
    }
  | {
      kind: 'orbs'
      colors: readonly string[]
      opacity?: number
    }
  | {
      kind: 'mesh'
      colors: readonly string[]
      opacity?: number
    }
  | {
      kind: 'waves'
      color: string
      opacity?: number
      bands?: number
    }
  | {
      kind: 'ribbons'
      colors: readonly string[]
      opacity?: number
      bands?: number
    }
  | {
      kind: 'chevrons'
      color: string
      size: number
      opacity?: number
    }
  | {
      kind: 'blocks'
      colors: readonly string[]
      opacity?: number
    }
  | {
      kind: 'arcs'
      colors: readonly string[]
      opacity?: number
    }
  | {
      kind: 'grid'
      color: string
      gap: number
      opacity?: number
    }
  | {
      kind: 'diamonds'
      color: string
      size: number
      opacity?: number
    }
  | {
      kind: 'triangles'
      colors: readonly string[]
      opacity?: number
    }
  | {
      kind: 'sparkles'
      colors: readonly string[]
      opacity?: number
    }
  | {
      kind: 'rings'
      colors: readonly string[]
      opacity?: number
    }
  | {
      kind: 'crosshatch'
      color: string
      width: number
      gap: number
      opacity?: number
    }

/** Distinct library tabs — each family is a different medium. */
export const STUDENT_COVER_STYLES = ['nature', 'shapes', 'patterns', 'quotes', 'soft'] as const

export type StudentCoverStyle = (typeof STUDENT_COVER_STYLES)[number]
export type StudentCoverProceduralStyle = 'shapes' | 'patterns' | 'soft'

export const STUDENT_COVER_STYLE_LABELS: Record<StudentCoverStyle, string> = {
  nature: 'Nature',
  shapes: 'Shapes',
  patterns: 'Patterns',
  quotes: 'Quotes',
  soft: 'Soft',
}

/** Procedural gradient+pattern preset (Shapes / Patterns / Soft). */
export interface StudentCoverGradientPreset {
  kind: 'procedural'
  id: string
  label: string
  style: StudentCoverProceduralStyle
  seed: string
  angleDeg: number
  stops: readonly string[]
  pattern?: StudentCoverPattern
}

export interface StudentCoverPhotoItem {
  kind: 'photo'
  id: string
  label: string
  style: 'nature'
  imageUrl: string
  thumbUrl: string
  credit: string
}

export interface StudentCoverQuoteItem {
  kind: 'quote'
  id: string
  label: string
  style: 'quotes'
  seed: string
  text: string
  attribution?: string
  angleDeg: number
  stops: readonly string[]
}

export type StudentCoverLibraryItem =
  | StudentCoverPhotoItem
  | StudentCoverGradientPreset
  | StudentCoverQuoteItem

const COVER_WASH_PALETTES: readonly (readonly string[])[] = [
  ['#ffe8c8', '#ffd0a8', '#f5c4b0'],
  ['#f3e8ff', '#e9d5ff', '#d8b4fe'],
  ['#e0f7fa', '#b2ebf2', '#80deea'],
  ['#e8eaf6', '#c5cae9', '#9fa8da'],
  ['#ffccbc', '#ffab91', '#ff8a65'],
  ['#e8f5e9', '#c8e6c9', '#a5d6a7'],
  ['#fff8e1', '#ffecb3', '#ffe082'],
  ['#fce4ec', '#f8bbd0', '#f48fb1'],
  ['#e3f2fd', '#bbdefb', '#64b5f6'],
  ['#fff3e0', '#ffe0b2', '#ffcc80'],
  ['#ede7f6', '#d1c4e9', '#b39ddb'],
  ['#e0f2f1', '#b2dfdb', '#80cbc4'],
]

const COVER_ACCENT_PALETTES: readonly (readonly string[])[] = [
  ['#ff6b6b', '#4ecdc4', '#ffe66d', '#7c5cff', '#ff9f1c'],
  ['#7e57c2', '#29b6f6', '#ff7043', '#66bb6a', '#ffca28'],
  ['#e91e63', '#9c27b0', '#ff5722', '#ffc107', '#26c6da'],
  ['#ef5350', '#42a5f5', '#66bb6a', '#ab47bc', '#ffa726'],
  ['#00838f', '#26a69a', '#00bcd4', '#7e57c2', '#ec407a'],
  ['#5c6bc0', '#26a69a', '#ec407a', '#ffca28', '#66bb6a'],
  ['#ff5722', '#ffca28', '#e91e63', '#7e57c2', '#42a5f5'],
  ['#0d47a1', '#1565c0', '#42a5f5', '#80deea', '#fff59d'],
]

function unsplashCover(photoId: string, thumb = false): string {
  const w = thumb ? 640 : 1600
  const h = thumb ? 200 : 500
  return `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=${w}&h=${h}&q=80`
}

function naturePhoto(
  id: string,
  label: string,
  photoId: string,
): StudentCoverPhotoItem {
  return {
    kind: 'photo',
    id,
    label,
    style: 'nature',
    credit: 'Photo via Unsplash',
    imageUrl: unsplashCover(photoId),
    thumbUrl: unsplashCover(photoId, true),
  }
}

/** Curated landscape / outdoor photos (fixed Unsplash IDs — no API key). */
export const NATURE_COVER_CATALOG: readonly StudentCoverPhotoItem[] = [
  naturePhoto('nature-alps', 'Alpine light', '1506905925346-21bda4d32df4'),
  naturePhoto('nature-forest', 'Forest path', '1441974231531-c6227db76b6e'),
  naturePhoto('nature-ocean', 'Ocean calm', '1505142468610-359e7d316be0'),
  naturePhoto('nature-meadow', 'Mountain meadow', '1464822759023-fed622ff2c3b'),
  naturePhoto('nature-lake', 'Still lake', '1439066615861-d1af74d74000'),
  naturePhoto('nature-beach', 'Sandy shore', '1507525428034-b723cf961d3e'),
  naturePhoto('nature-desert', 'Desert dunes', '1509316785289-025f5b846b35'),
  naturePhoto('nature-flowers', 'Wildflowers', '1490750965861-098cc86c16e8'),
  naturePhoto('nature-clouds', 'Blue sky', '1513002749550-c59d514eceb8'),
  naturePhoto('nature-snow', 'Snow peaks', '1418985991508-e0b2c41ba78e'),
  naturePhoto('nature-river', 'River bend', '1433086966358-548436cba1f5'),
  naturePhoto('nature-canyon', 'Canyon walls', '1469474968028-56623f02e42e'),
  naturePhoto('nature-fog', 'Morning fog', '1470071459604-3b5ec3a7fe05'),
  naturePhoto('nature-valley', 'Green valley', '1501785888041-af3ef285b470'),
  naturePhoto('nature-cliff', 'Sea cliff', '1472214103451-9374bd1c798e'),
  naturePhoto('nature-bamboo', 'Bamboo grove', '1528183429752-a97d0bf99b5a'),
  naturePhoto('nature-wheat', 'Golden field', '1500382017468-9049fed747ef'),
  naturePhoto('nature-lavender', 'Purple hills', '1464822759023-fed622ff2c3b'),
  naturePhoto('nature-coral', 'Tropical water', '1559827260-dc66d52bef19'),
  naturePhoto('nature-pine', 'Pine ridge', '1448375240586-882707db888b'),
  naturePhoto('nature-trail', 'Forest light', '1441974231531-c6227db76b6e'),
  naturePhoto('nature-horizon', 'High peaks', '1506905925346-21bda4d32df4'),
]

const CLASSROOM_QUOTES: readonly { text: string; attribution?: string; label: string }[] = [
  { text: 'Mistakes help us learn.', label: 'Mistakes' },
  { text: 'Every day is a new chance.', label: 'New chance' },
  { text: 'Practice makes progress.', label: 'Progress' },
  { text: 'Be brave. Try again.', label: 'Be brave' },
  { text: 'Small steps still count.', label: 'Small steps' },
  { text: 'Listen. Speak. Grow.', label: 'Listen speak' },
  { text: 'Curiosity is a superpower.', label: 'Curiosity' },
  { text: 'You belong here.', label: 'Belong' },
  { text: 'Ask questions. Find answers.', label: 'Ask' },
  { text: 'Kind words open doors.', label: 'Kind words' },
  { text: 'Today we learn together.', label: 'Together' },
  { text: 'English is an adventure.', label: 'Adventure' },
  { text: 'Keep going. You’ve got this.', label: 'Keep going' },
  { text: 'Read more. Dream more.', label: 'Read dream' },
  { text: 'Words can change the world.', label: 'Words' },
  { text: 'Try your best today.', label: 'Best today' },
  { text: 'Learning is a journey.', attribution: 'Classroom', label: 'Journey' },
  { text: 'One word at a time.', label: 'One word' },
  { text: 'Courage over perfect.', label: 'Courage' },
  { text: 'Hello, new idea!', label: 'New idea' },
  { text: 'Share your voice.', label: 'Your voice' },
  { text: 'Wonder is welcome.', label: 'Wonder' },
  { text: 'Slow is still moving.', label: 'Slow' },
  { text: 'Celebrate small wins.', label: 'Small wins' },
]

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

function takeColors(palette: readonly string[], hash: number, count: number): string[] {
  const start = hash % palette.length
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    out.push(palette[(start + i) % palette.length]!)
  }
  return out
}

export function isStudentCoverStyle(value: string): value is StudentCoverStyle {
  return (STUDENT_COVER_STYLES as readonly string[]).includes(value)
}

export function coverLibraryItemsEqual(a: StudentCoverLibraryItem, b: StudentCoverLibraryItem): boolean {
  return a.id === b.id
}

/** @deprecated Prefer coverLibraryItemsEqual */
export function coverPresetsEqual(a: StudentCoverGradientPreset, b: StudentCoverGradientPreset): boolean {
  return a.id === b.id
}

export function buildCoverPresetFromSeed(
  style: StudentCoverProceduralStyle,
  seed: string,
): StudentCoverGradientPreset {
  const hash = hashString(`${style}:${seed}`)
  const wash = pickFrom(COVER_WASH_PALETTES, hash)
  const accents = pickFrom(COVER_ACCENT_PALETTES, hash >>> 5)
  const angleDeg = 100 + (hash % 81)
  const label = `${STUDENT_COVER_STYLE_LABELS[style]} ${((hash >>> 9) % 90) + 10}`
  const id = `${style}-${seed}`

  const base = {
    kind: 'procedural' as const,
    id,
    label,
    style,
    seed,
    angleDeg,
    stops: wash,
  }

  if (style === 'soft') return base

  if (style === 'shapes') {
    const roll = hash % 4
    if (roll === 0) {
      return {
        ...base,
        pattern: {
          kind: 'blocks',
          colors: takeColors(accents, hash >>> 2, 5),
          opacity: 0.55,
        },
      }
    }
    if (roll === 1) {
      return {
        ...base,
        pattern: {
          kind: 'triangles',
          colors: takeColors(accents, hash >>> 3, 5),
          opacity: 0.5,
        },
      }
    }
    if (roll === 2) {
      return {
        ...base,
        pattern: {
          kind: 'diamonds',
          color: accents[0]!,
          size: 22 + (hash % 12),
          opacity: 0.35,
        },
      }
    }
    return {
      ...base,
      pattern: {
        kind: 'orbs',
        colors: takeColors(accents, hash >>> 2, 5),
        opacity: 0.48,
      },
    }
  }

  // patterns
  const roll = hash % 5
  if (roll === 0) {
    return {
      ...base,
      pattern: {
        kind: 'stripes',
        color: accents[0]!,
        width: 8 + (hash % 12),
        gap: 14 + (hash % 14),
        angleDeg: -35 + (hash % 70),
        opacity: 0.28,
      },
    }
  }
  if (roll === 1) {
    return {
      ...base,
      pattern: {
        kind: 'dots',
        color: accents[1 % accents.length]!,
        size: 6 + (hash % 5),
        gap: 18 + (hash % 10),
        opacity: 0.35,
      },
    }
  }
  if (roll === 2) {
    return {
      ...base,
      pattern: {
        kind: 'grid',
        color: accents[hash % accents.length]!,
        gap: 16 + (hash % 12),
        opacity: 0.4,
      },
    }
  }
  if (roll === 3) {
    return {
      ...base,
      pattern: {
        kind: 'crosshatch',
        color: accents[0]!,
        width: 2 + (hash % 2),
        gap: 14 + (hash % 10),
        opacity: 0.28,
      },
    }
  }
  return {
    ...base,
    pattern: {
      kind: 'chevrons',
      color: accents[1 % accents.length]!,
      size: 16 + (hash % 12),
      opacity: 0.3,
    },
  }
}

export function buildQuoteCoverFromSeed(seed: string): StudentCoverQuoteItem {
  const hash = hashString(`quotes:${seed}`)
  const quote = pickFrom(CLASSROOM_QUOTES, hash)
  const wash = pickFrom(COVER_WASH_PALETTES, hash >>> 3)
  return {
    kind: 'quote',
    id: `quotes-${seed}`,
    label: quote.label,
    style: 'quotes',
    seed,
    text: quote.text,
    attribution: quote.attribution,
    angleDeg: 120 + (hash % 40),
    stops: wash,
  }
}

/**
 * Library grid for one cover tab. `shuffleKey` changes the option set.
 */
export function buildStudentCoverLibraryGrid(args: {
  style: StudentCoverStyle
  count?: number
  shuffleKey?: number
}): StudentCoverLibraryItem[] {
  const count = Math.max(1, args.count ?? 12)
  const shuffleKey = args.shuffleKey ?? 0

  if (args.style === 'nature') {
    const offset = (shuffleKey * 7) % NATURE_COVER_CATALOG.length
    const out: StudentCoverPhotoItem[] = []
    for (let i = 0; i < Math.min(count, NATURE_COVER_CATALOG.length); i++) {
      out.push(NATURE_COVER_CATALOG[(offset + i) % NATURE_COVER_CATALOG.length]!)
    }
    return out
  }

  if (args.style === 'quotes') {
    const baseHash = hashString(`quotes:${shuffleKey}`)
    const results: StudentCoverQuoteItem[] = []
    const seen = new Set<string>()
    let i = 0
    while (results.length < count && i < count * 4) {
      const seed = `q-${shuffleKey}-${i}-${(baseHash + i * 2654435761) >>> 0}`
      const item = buildQuoteCoverFromSeed(seed)
      if (!seen.has(item.text)) {
        seen.add(item.text)
        results.push(item)
      }
      i += 1
    }
    return results
  }

  const baseHash = hashString(`${args.style}:${shuffleKey}`)
  const results: StudentCoverGradientPreset[] = []
  const seen = new Set<string>()
  let i = 0
  while (results.length < count && i < count * 4) {
    const seed = `${args.style}-${shuffleKey}-${i}-${(baseHash + i * 2654435761) >>> 0}`
    const preset = buildCoverPresetFromSeed(args.style, seed)
    if (!seen.has(preset.id)) {
      seen.add(preset.id)
      results.push(preset)
    }
    i += 1
  }
  return results
}

export async function fetchNatureCoverBlob(item: StudentCoverPhotoItem): Promise<Blob> {
  const res = await fetch(item.imageUrl)
  if (!res.ok) throw new Error('Could not download nature cover.')
  return res.blob()
}

export async function renderLibraryCoverToFile(
  item: StudentCoverLibraryItem,
  studentId: string,
): Promise<File> {
  if (item.kind === 'photo') {
    const blob = await fetchNatureCoverBlob(item)
    const type = blob.type || 'image/jpeg'
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'
    return new File([blob], `${studentId}-${item.id}.${ext}`, { type })
  }
  if (item.kind === 'quote') {
    const blob = await renderQuoteCoverToPngBlob(item)
    return new File([blob], `${studentId}-${item.id}.png`, { type: 'image/png' })
  }
  const blob = await renderCoverPresetToPngBlob(item)
  return new File([blob], `${studentId}-${item.id}.png`, { type: 'image/png' })
}

/**
 * Draw a quote cover to a PNG blob. Browser-only (uses canvas).
 */
const COVER_RENDER_WIDTH = 1600
const COVER_RENDER_HEIGHT = 500

export async function renderQuoteCoverToPngBlob(
  item: StudentCoverQuoteItem,
  size: { width?: number; height?: number } = {},
): Promise<Blob> {
  const width = size.width ?? COVER_RENDER_WIDTH
  const height = size.height ?? COVER_RENDER_HEIGHT
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not prepare cover image.')

  paintGradient(ctx, width, height, {
    kind: 'procedural',
    id: item.id,
    label: item.label,
    style: 'soft',
    seed: item.seed,
    angleDeg: item.angleDeg,
    stops: item.stops,
  })

  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fillRect(width * 0.08, height * 0.18, width * 0.84, height * 0.64)

  ctx.fillStyle = 'rgba(20,20,30,0.88)'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const maxWidth = width * 0.72
  const fontSize = Math.round(height * 0.16)
  ctx.font = `600 ${fontSize}px Georgia, "Times New Roman", serif`
  wrapFillText(ctx, `"${item.text}"`, width / 2, height * 0.48, maxWidth, fontSize * 1.25)

  if (item.attribution) {
    ctx.font = `500 ${Math.round(fontSize * 0.45)}px system-ui, sans-serif`
    ctx.fillStyle = 'rgba(20,20,30,0.55)'
    ctx.fillText(`— ${item.attribution}`, width / 2, height * 0.72)
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((next) => resolve(next), 'image/png')
  })
  if (!blob) throw new Error('Could not encode quote cover.')
  return blob
}

function wrapFillText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  const startY = y - ((lines.length - 1) * lineHeight) / 2
  lines.forEach((row, index) => {
    ctx.fillText(row, x, startY + index * lineHeight)
  })
}

export function coverPresetCssGradient(preset: StudentCoverGradientPreset): string {
  const stops = preset.stops.join(', ')
  return `linear-gradient(${preset.angleDeg}deg, ${stops})`
}

/** CSS background layers for thumbs/preview (gradient + approximate pattern). */
export function coverPresetBackgroundStyle(
  preset: StudentCoverGradientPreset,
): { backgroundImage: string; backgroundSize?: string; backgroundPosition?: string } {
  const gradient = coverPresetCssGradient(preset)
  const pattern = preset.pattern
  if (!pattern) {
    return { backgroundImage: gradient }
  }

  const opacity = pattern.opacity ?? 0.4
  switch (pattern.kind) {
    case 'dots': {
      const color = withAlpha(pattern.color, opacity)
      return {
        backgroundImage: [
          `radial-gradient(circle, ${color} ${pattern.size * 0.45}px, transparent ${pattern.size * 0.5}px)`,
          gradient,
        ].join(', '),
        backgroundSize: `${pattern.gap}px ${pattern.gap}px, auto`,
      }
    }
    case 'polka': {
      const layers = pattern.colors.map((color, index) => {
        const ox = (index % 3) * (pattern.gap / 3)
        const oy = Math.floor(index / 3) * (pattern.gap / 3)
        return `radial-gradient(circle at ${ox + pattern.size}px ${oy + pattern.size}px, ${withAlpha(color, opacity)} ${pattern.size * 0.45}px, transparent ${pattern.size * 0.5}px)`
      })
      return {
        backgroundImage: [...layers, gradient].join(', '),
        backgroundSize: `${pattern.gap}px ${pattern.gap}px, `.repeat(layers.length) + 'auto',
      }
    }
    case 'stripes': {
      const color = withAlpha(pattern.color, opacity)
      return {
        backgroundImage: [
          `repeating-linear-gradient(${pattern.angleDeg}deg, ${color} 0 ${pattern.width}px, transparent ${pattern.width}px ${pattern.width + pattern.gap}px)`,
          gradient,
        ].join(', '),
      }
    }
    case 'crosshatch': {
      const color = withAlpha(pattern.color, opacity)
      return {
        backgroundImage: [
          `repeating-linear-gradient(45deg, ${color} 0 ${pattern.width}px, transparent ${pattern.width}px ${pattern.gap}px)`,
          `repeating-linear-gradient(-45deg, ${color} 0 ${pattern.width}px, transparent ${pattern.width}px ${pattern.gap}px)`,
          gradient,
        ].join(', '),
      }
    }
    case 'orbs': {
      const positions = ['12% 30%', '78% 22%', '55% 70%', '28% 78%', '88% 68%']
      const layers = pattern.colors.slice(0, 5).map((color, index) => {
        const pos = positions[index] ?? `${20 + index * 15}% ${40 + (index % 3) * 20}%`
        return `radial-gradient(circle at ${pos}, ${withAlpha(color, opacity)} 0%, transparent 42%)`
      })
      return { backgroundImage: [...layers, gradient].join(', ') }
    }
    case 'mesh': {
      const positions = ['8% 20%', '72% 10%', '40% 55%', '90% 60%', '20% 85%', '60% 90%']
      const layers = pattern.colors.slice(0, 6).map((color, index) => {
        const pos = positions[index] ?? `${15 + index * 14}% ${25 + (index % 4) * 18}%`
        return `radial-gradient(ellipse 55% 70% at ${pos}, ${withAlpha(color, opacity)} 0%, transparent 55%)`
      })
      return { backgroundImage: [...layers, gradient].join(', ') }
    }
    case 'waves': {
      const color = withAlpha(pattern.color, opacity)
      const bands = pattern.bands ?? 4
      const layers: string[] = []
      for (let i = 0; i < bands; i++) {
        const y = 18 + i * (64 / bands)
        layers.push(
          `radial-gradient(120% 40% at 50% ${y}%, transparent 55%, ${color} 56%, transparent 62%)`,
        )
      }
      return { backgroundImage: [...layers, gradient].join(', ') }
    }
    case 'ribbons': {
      const bands = pattern.bands ?? 3
      const layers = Array.from({ length: bands }, (_, i) => {
        const color = withAlpha(pattern.colors[i % pattern.colors.length]!, opacity)
        const y = 22 + i * (55 / Math.max(1, bands))
        return `radial-gradient(140% 55% at 50% ${y}%, transparent 48%, ${color} 50%, transparent 58%)`
      })
      return { backgroundImage: [...layers, gradient].join(', ') }
    }
    case 'chevrons': {
      const color = withAlpha(pattern.color, opacity)
      const s = pattern.size
      return {
        backgroundImage: [
          `repeating-linear-gradient(135deg, ${color} 0 ${s * 0.35}px, transparent ${s * 0.35}px ${s}px)`,
          `repeating-linear-gradient(45deg, ${color} 0 ${s * 0.35}px, transparent ${s * 0.35}px ${s}px)`,
          gradient,
        ].join(', '),
      }
    }
    case 'diamonds': {
      const color = withAlpha(pattern.color, opacity)
      const s = pattern.size
      return {
        backgroundImage: [
          `repeating-linear-gradient(45deg, ${color} 0 1.5px, transparent 1.5px ${s}px)`,
          `repeating-linear-gradient(-45deg, ${color} 0 1.5px, transparent 1.5px ${s}px)`,
          gradient,
        ].join(', '),
      }
    }
    case 'grid': {
      const color = withAlpha(pattern.color, opacity)
      return {
        backgroundImage: [
          `linear-gradient(${color} 1px, transparent 1px)`,
          `linear-gradient(90deg, ${color} 1px, transparent 1px)`,
          gradient,
        ].join(', '),
        backgroundSize: `${pattern.gap}px ${pattern.gap}px, ${pattern.gap}px ${pattern.gap}px, auto`,
      }
    }
    case 'blocks': {
      const colors = pattern.colors
      const a = withAlpha(colors[0] ?? '#888', opacity)
      const b = withAlpha(colors[1] ?? '#666', opacity)
      const c = withAlpha(colors[2] ?? '#999', opacity)
      const d = withAlpha(colors[3] ?? '#777', opacity)
      return {
        backgroundImage: [
          `linear-gradient(90deg, ${a} 25%, transparent 25%)`,
          `linear-gradient(90deg, transparent 50%, ${b} 50%, ${b} 75%, transparent 75%)`,
          `linear-gradient(${c} 33%, transparent 33%, transparent 66%, ${d} 66%)`,
          gradient,
        ].join(', '),
        backgroundSize: '48px 48px, 48px 48px, 48px 48px, auto',
      }
    }
    case 'triangles': {
      const a = withAlpha(pattern.colors[0] ?? '#888', opacity)
      const b = withAlpha(pattern.colors[1] ?? '#666', opacity)
      return {
        backgroundImage: [
          `repeating-linear-gradient(60deg, ${a} 0 12px, transparent 12px 28px)`,
          `repeating-linear-gradient(-60deg, ${b} 0 10px, transparent 10px 26px)`,
          gradient,
        ].join(', '),
      }
    }
    case 'arcs': {
      const layers = pattern.colors.slice(0, 3).map((color, index) => {
        const inset = 18 + index * 16
        return `radial-gradient(circle at 50% 120%, transparent ${inset}%, ${withAlpha(color, opacity)} ${inset + 1}%, transparent ${inset + 8}%)`
      })
      return { backgroundImage: [...layers, gradient].join(', ') }
    }
    case 'rings': {
      const positions = ['18% 35%', '72% 28%', '48% 72%', '85% 70%']
      const layers = pattern.colors.slice(0, 4).map((color, index) => {
        const pos = positions[index] ?? `${20 + index * 18}% 50%`
        return `radial-gradient(circle at ${pos}, transparent 10%, ${withAlpha(color, opacity)} 11%, ${withAlpha(color, opacity)} 14%, transparent 15%)`
      })
      return { backgroundImage: [...layers, gradient].join(', ') }
    }
    case 'sparkles': {
      const layers = pattern.colors.slice(0, 4).map((color, index) => {
        const ox = (index % 2) * 14
        const oy = Math.floor(index / 2) * 16
        return `radial-gradient(circle at ${8 + ox}px ${8 + oy}px, ${withAlpha(color, opacity)} 0 1.5px, transparent 2px)`
      })
      return {
        backgroundImage: [...layers, gradient].join(', '),
        backgroundSize: '36px 36px, 40px 40px, 32px 32px, 44px 44px, auto',
      }
    }
    default:
      return { backgroundImage: gradient }
  }
}

/**
 * Draw a gradient preset to a PNG blob for upload as a student cover.
 * Browser-only (uses canvas).
 */
export async function renderCoverPresetToPngBlob(
  preset: StudentCoverGradientPreset,
  size: { width?: number; height?: number } = {},
): Promise<Blob> {
  const width = size.width ?? COVER_RENDER_WIDTH
  const height = size.height ?? COVER_RENDER_HEIGHT
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not prepare cover image.')

  paintGradient(ctx, width, height, preset)
  if (preset.pattern) {
    paintPattern(ctx, width, height, preset.pattern)
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((next) => resolve(next), 'image/png')
  })
  if (!blob) throw new Error('Could not encode cover image.')
  return blob
}

function paintGradient(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  preset: StudentCoverGradientPreset,
) {
  const angleRad = (preset.angleDeg * Math.PI) / 180
  const cos = Math.cos(angleRad)
  const sin = Math.sin(angleRad)
  const halfDiag = Math.sqrt(width * width + height * height) / 2
  const cx = width / 2
  const cy = height / 2
  const x0 = cx - cos * halfDiag
  const y0 = cy - sin * halfDiag
  const x1 = cx + cos * halfDiag
  const y1 = cy + sin * halfDiag

  const gradient = ctx.createLinearGradient(x0, y0, x1, y1)
  const last = Math.max(1, preset.stops.length - 1)
  preset.stops.forEach((stop, index) => {
    gradient.addColorStop(index / last, stop)
  })
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
}

function paintPattern(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  pattern: StudentCoverPattern,
) {
  const scale = width / 400
  const opacity = pattern.opacity ?? 0.4
  ctx.save()
  ctx.globalAlpha = opacity

  switch (pattern.kind) {
    case 'dots': {
      const size = pattern.size * scale
      const gap = pattern.gap * scale
      ctx.fillStyle = pattern.color
      for (let y = gap / 2; y < height + gap; y += gap) {
        for (let x = gap / 2; x < width + gap; x += gap) {
          ctx.beginPath()
          ctx.arc(x, y, size / 2, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      break
    }
    case 'polka': {
      const size = pattern.size * scale
      const gap = pattern.gap * scale
      let colorIndex = 0
      for (let row = 0, y = gap / 2; y < height + gap; row++, y += gap) {
        const offset = row % 2 === 0 ? 0 : gap / 2
        for (let x = gap / 2 + offset; x < width + gap; x += gap) {
          ctx.fillStyle = pattern.colors[colorIndex % pattern.colors.length]!
          colorIndex += 1
          ctx.beginPath()
          ctx.arc(x, y, size / 2, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      break
    }
    case 'stripes': {
      paintStripes(ctx, width, height, pattern.color, pattern.width * scale, pattern.gap * scale, pattern.angleDeg)
      break
    }
    case 'crosshatch': {
      paintStripes(ctx, width, height, pattern.color, pattern.width * scale, pattern.gap * scale, 45)
      paintStripes(ctx, width, height, pattern.color, pattern.width * scale, pattern.gap * scale, -45)
      break
    }
    case 'orbs': {
      const placements = [
        { x: 0.12, y: 0.3, r: 0.22 },
        { x: 0.78, y: 0.22, r: 0.26 },
        { x: 0.55, y: 0.7, r: 0.24 },
        { x: 0.28, y: 0.78, r: 0.18 },
        { x: 0.88, y: 0.68, r: 0.2 },
      ]
      pattern.colors.slice(0, placements.length).forEach((color, index) => {
        paintSoftOrb(ctx, width, height, placements[index]!, color)
      })
      break
    }
    case 'mesh': {
      const placements = [
        { x: 0.08, y: 0.2, r: 0.38 },
        { x: 0.72, y: 0.12, r: 0.42 },
        { x: 0.4, y: 0.55, r: 0.4 },
        { x: 0.9, y: 0.6, r: 0.36 },
        { x: 0.2, y: 0.85, r: 0.34 },
        { x: 0.6, y: 0.9, r: 0.32 },
      ]
      pattern.colors.slice(0, placements.length).forEach((color, index) => {
        paintSoftOrb(ctx, width, height, placements[index]!, color)
      })
      break
    }
    case 'waves': {
      const bands = pattern.bands ?? 4
      ctx.strokeStyle = pattern.color
      ctx.lineWidth = Math.max(3, 6 * scale)
      ctx.lineCap = 'round'
      for (let i = 0; i < bands; i++) {
        paintSine(ctx, width, height, i, bands)
      }
      break
    }
    case 'ribbons': {
      const bands = pattern.bands ?? 3
      for (let i = 0; i < bands; i++) {
        ctx.strokeStyle = pattern.colors[i % pattern.colors.length]!
        ctx.lineWidth = Math.max(10, 18 * scale - i * 2)
        ctx.lineCap = 'round'
        paintSine(ctx, width, height, i, bands)
      }
      break
    }
    case 'chevrons': {
      const size = pattern.size * scale
      ctx.strokeStyle = pattern.color
      ctx.lineWidth = Math.max(2, 3.5 * scale)
      ctx.lineJoin = 'round'
      for (let y = -size; y < height + size; y += size) {
        ctx.beginPath()
        for (let x = -size; x < width + size; x += size * 2) {
          ctx.moveTo(x, y + size)
          ctx.lineTo(x + size, y)
          ctx.lineTo(x + size * 2, y + size)
        }
        ctx.stroke()
      }
      break
    }
    case 'diamonds': {
      const size = pattern.size * scale
      ctx.strokeStyle = pattern.color
      ctx.lineWidth = Math.max(1.5, 2.5 * scale)
      for (let y = -size; y < height + size; y += size) {
        for (let x = -size; x < width + size; x += size) {
          const ox = (Math.floor(y / size) % 2) * (size / 2)
          ctx.beginPath()
          ctx.moveTo(x + ox, y + size / 2)
          ctx.lineTo(x + ox + size / 2, y)
          ctx.lineTo(x + ox + size, y + size / 2)
          ctx.lineTo(x + ox + size / 2, y + size)
          ctx.closePath()
          ctx.stroke()
        }
      }
      break
    }
    case 'grid': {
      const gap = pattern.gap * scale
      ctx.strokeStyle = pattern.color
      ctx.lineWidth = Math.max(1, 1.25 * scale)
      for (let x = 0; x <= width; x += gap) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, height)
        ctx.stroke()
      }
      for (let y = 0; y <= height; y += gap) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()
      }
      break
    }
    case 'blocks': {
      const cols = 8
      const rows = 3
      const cellW = width / cols
      const cellH = height / rows
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          if ((row + col) % 2 === 0) continue
          const color = pattern.colors[(row * cols + col) % pattern.colors.length]!
          ctx.fillStyle = color
          const pad = Math.min(cellW, cellH) * 0.12
          ctx.fillRect(col * cellW + pad, row * cellH + pad, cellW - pad * 2, cellH - pad * 2)
        }
      }
      break
    }
    case 'triangles': {
      const cols = 10
      const rows = 3
      const cellW = width / cols
      const cellH = height / rows
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const color = pattern.colors[(row * cols + col) % pattern.colors.length]!
          ctx.fillStyle = color
          const x = col * cellW
          const y = row * cellH
          ctx.beginPath()
          if ((row + col) % 2 === 0) {
            ctx.moveTo(x, y + cellH)
            ctx.lineTo(x + cellW / 2, y)
            ctx.lineTo(x + cellW, y + cellH)
          } else {
            ctx.moveTo(x, y)
            ctx.lineTo(x + cellW, y)
            ctx.lineTo(x + cellW / 2, y + cellH)
          }
          ctx.closePath()
          ctx.fill()
        }
      }
      break
    }
    case 'arcs': {
      ctx.translate(width / 2, height * 1.15)
      pattern.colors.slice(0, 3).forEach((color, index) => {
        const radius = height * (0.85 + index * 0.28)
        ctx.strokeStyle = color
        ctx.lineWidth = Math.max(8, 14 * scale - index * 2)
        ctx.beginPath()
        ctx.arc(0, 0, radius, Math.PI * 1.05, Math.PI * 1.95)
        ctx.stroke()
      })
      break
    }
    case 'rings': {
      const placements = [
        { x: 0.18, y: 0.35, r: 0.16 },
        { x: 0.72, y: 0.28, r: 0.2 },
        { x: 0.48, y: 0.72, r: 0.18 },
        { x: 0.85, y: 0.7, r: 0.14 },
      ]
      pattern.colors.slice(0, placements.length).forEach((color, index) => {
        const spot = placements[index]!
        const radius = Math.min(width, height) * spot.r
        ctx.strokeStyle = color
        ctx.lineWidth = Math.max(4, 7 * scale)
        ctx.beginPath()
        ctx.arc(width * spot.x, height * spot.y, radius, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(width * spot.x, height * spot.y, radius * 0.55, 0, Math.PI * 2)
        ctx.stroke()
      })
      break
    }
    case 'sparkles': {
      const count = 48
      for (let i = 0; i < count; i++) {
        const color = pattern.colors[i % pattern.colors.length]!
        // Deterministic scatter (no Math.random) so Apply matches preview intent.
        const x = ((i * 97) % 1000) / 1000
        const y = ((i * 57 + 13) % 1000) / 1000
        const size = (3 + (i % 5)) * scale * 0.7
        paintSparkle(ctx, width * x, height * y, size, color)
      }
      break
    }
  }

  ctx.restore()
}

function paintStripes(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
  stripeWidth: number,
  gap: number,
  angleDeg: number,
) {
  ctx.save()
  const period = stripeWidth + gap
  const angleRad = (angleDeg * Math.PI) / 180
  ctx.translate(width / 2, height / 2)
  ctx.rotate(angleRad)
  ctx.fillStyle = color
  const span = Math.sqrt(width * width + height * height) * 1.2
  for (let x = -span; x < span; x += period) {
    ctx.fillRect(x, -span, stripeWidth, span * 2)
  }
  ctx.restore()
}

function paintSoftOrb(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  spot: { x: number; y: number; r: number },
  color: string,
) {
  const radius = Math.min(width, height) * spot.r
  const gradient = ctx.createRadialGradient(
    width * spot.x,
    height * spot.y,
    0,
    width * spot.x,
    height * spot.y,
    radius,
  )
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, withAlpha(color, 0))
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(width * spot.x, height * spot.y, radius, 0, Math.PI * 2)
  ctx.fill()
}

function paintSine(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  index: number,
  bands: number,
) {
  const baseY = height * (0.2 + (index / Math.max(1, bands - 1)) * 0.6)
  const amplitude = height * (0.06 + (index % 2) * 0.02)
  const wavelength = width / (2.5 + (index % 3) * 0.4)
  ctx.beginPath()
  for (let x = 0; x <= width; x += 4) {
    const y = baseY + Math.sin((x / wavelength) * Math.PI * 2 + index) * amplitude
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}

function paintSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.lineTo(x + size * 0.35, y)
  ctx.lineTo(x, y + size)
  ctx.lineTo(x - size * 0.35, y)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x - size, y)
  ctx.lineTo(x, y + size * 0.35)
  ctx.lineTo(x + size, y)
  ctx.lineTo(x, y - size * 0.35)
  ctx.closePath()
  ctx.fill()
}

function withAlpha(color: string, alpha: number): string {
  const hex = color.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
    const r = Number.parseInt(hex.slice(1, 3), 16)
    const g = Number.parseInt(hex.slice(3, 5), 16)
    const b = Number.parseInt(hex.slice(5, 7), 16)
    return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha)})`
  }
  if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
    const r = Number.parseInt(hex[1]! + hex[1]!, 16)
    const g = Number.parseInt(hex[2]! + hex[2]!, 16)
    const b = Number.parseInt(hex[3]! + hex[3]!, 16)
    return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha)})`
  }
  return color
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}
