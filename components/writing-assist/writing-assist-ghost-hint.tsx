'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import type { GhostSuggestion } from '@/lib/writing-assist/ghost-complete'
import { planGhostAccept } from '@/lib/writing-assist/accept-ghost'
import { replaceTextareaTextUndoable } from '@/lib/writing-assist/caret-text'
import { getPartialWordAtCaret } from '@/lib/writing-assist/ghost-complete'
import type { CorrectionResult } from '@/lib/writing-assist/spell-engine'
import { useWritingAssistContext } from '@/lib/writing-assist/writing-assist-context'
import {
  suggestionThemeVars,
  useAppSuggestionTheme,
  useSuggestionStyle,
  type SuggestionStyle,
  type SuggestionTheme,
} from '@/lib/writing-assist/suggestion-style'
import { cn } from '@/lib/utils'

type GhostMirrorStyle = CSSProperties

const STRIP_Z_INDEX = 10050
const VIEWPORT_PAD = 12
const MAX_VISIBLE_CANDIDATES = 3

/**
 * One bar, three looks. Colors come from `--wa-*` CSS variables set on the bar root
 * (see `suggestionThemeVars`), so light/dark can be forced per instance (settings previews)
 * or follow the app theme.
 */
const BAR_BASE = 'inline-flex w-max max-w-full items-center overflow-hidden'

const BAR_BY_STYLE: Record<SuggestionStyle, string> = {
  // Plain floating bar (Windows / Apple style): white surface, hairline border, soft shadow.
  native:
    'gap-0 rounded-[10px] border border-[var(--wa-border)] bg-[var(--wa-bg)] px-1 py-1 shadow-[var(--wa-shadow)]',
  // Almost no container: faint backing only so words stay legible over page art.
  minimal: 'gap-0 rounded-md bg-[var(--wa-minimal-bg)] px-0.5 backdrop-blur-[2px]',
  // One shared, softly tinted neutral container.
  soft: 'gap-0.5 rounded-[10px] border border-[var(--wa-soft-border)] bg-[var(--wa-soft-bg)] p-[3px]',
}

const ITEM_BASE =
  'inline-flex shrink-0 select-none items-center whitespace-nowrap text-[14px] font-normal leading-none tracking-normal outline-none transition-colors duration-100'

const ITEM_SHAPE_BY_STYLE: Record<SuggestionStyle, string> = {
  native: 'h-8 rounded-md px-3.5',
  minimal: 'h-7 rounded px-2.5',
  soft: 'h-8 rounded-md px-3',
}

const ITEM_IDLE_BY_STYLE: Record<SuggestionStyle, string> = {
  native: 'text-[var(--wa-text)] hover:bg-[var(--wa-hover)]',
  minimal: 'text-[var(--wa-text)] hover:bg-[var(--wa-hover)]',
  soft: 'text-[var(--wa-text)] hover:bg-[var(--wa-hover)]',
}

// Active = the item Tab accepts. Neutral grey only: no accent color, no weight change.
const ITEM_ACTIVE_BY_STYLE: Record<SuggestionStyle, string> = {
  native: 'bg-[var(--wa-active-bg)] text-[var(--wa-text)]',
  minimal: 'bg-[var(--wa-active-bg)] text-[var(--wa-text)]',
  soft: 'bg-[var(--wa-soft-active-bg)] text-[var(--wa-text)] shadow-[var(--wa-soft-active-shadow)]',
}

type CaretAnchor = {
  /** Viewport x of the start of the word being typed. */
  left: number
  /** Viewport y of the top of the line holding that word. */
  lineTop: number
  /** Viewport y of the bottom of that line. */
  lineBottom: number
}

/** Copied onto the off-screen mirror so wrapping matches the textarea exactly. */
const MIRROR_STYLE_PROPS = [
  'boxSizing',
  'fontFamily',
  'fontSize',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'letterSpacing',
  'wordSpacing',
  'textTransform',
  'textIndent',
  'textAlign',
  'tabSize',
  'whiteSpace',
  'overflowWrap',
  'wordBreak',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
] as const

/** Viewport position of the line containing `index` inside a textarea (scale-aware). */
function measureTextareaIndex(ta: HTMLTextAreaElement, index: number): CaretAnchor | null {
  const taRect = ta.getBoundingClientRect()
  if (taRect.width === 0 && taRect.height === 0) return null

  const cs = window.getComputedStyle(ta)
  const scale = ta.offsetWidth > 0 ? taRect.width / ta.offsetWidth : 1

  const mirror = document.createElement('div')
  const ms = mirror.style
  for (const prop of MIRROR_STYLE_PROPS) {
    ms[prop] = cs[prop]
  }
  ms.borderStyle = 'solid'
  ms.borderColor = 'transparent'
  ms.position = 'absolute'
  ms.top = '0'
  ms.left = '-9999px'
  ms.visibility = 'hidden'
  ms.overflow = 'hidden'
  ms.width = `${ta.offsetWidth}px`
  ms.height = 'auto'
  ms.lineHeight = cs.lineHeight

  const parsedLh = parseFloat(cs.lineHeight)
  const lineHeightPx = Number.isFinite(parsedLh) ? parsedLh : parseFloat(cs.fontSize) * 1.2

  const head = ta.value.slice(0, index)
  mirror.appendChild(document.createTextNode(head))
  const marker = document.createElement('span')
  marker.style.display = 'inline-block'
  marker.style.width = '0'
  marker.style.height = `${lineHeightPx}px`
  marker.style.verticalAlign = 'top'
  mirror.appendChild(marker)
  mirror.appendChild(document.createTextNode(ta.value.slice(index) || '.'))
  document.body.appendChild(mirror)

  const borderLeft = parseFloat(cs.borderLeftWidth) || 0
  const borderTop = parseFloat(cs.borderTopWidth) || 0
  const x = marker.offsetLeft
  const y = marker.offsetTop
  document.body.removeChild(mirror)

  const left = taRect.left + (borderLeft + x - ta.scrollLeft) * scale
  const lineTop = taRect.top + (borderTop + y - ta.scrollTop) * scale
  return { left, lineTop, lineBottom: lineTop + lineHeightPx * scale }
}

/** Finds the textarea this ghost UI belongs to (focused one wins). */
function findOwnerTextarea(anchor: HTMLElement | null): HTMLTextAreaElement | null {
  if (!anchor) return null
  const parent = anchor.parentElement
  if (!parent) return null
  const active = document.activeElement
  if (active instanceof HTMLTextAreaElement && parent.contains(active)) return active
  return (
    parent.querySelector<HTMLTextAreaElement>('textarea') ??
    parent.parentElement?.querySelector<HTMLTextAreaElement>('textarea') ??
    null
  )
}

function useCaretAnchor(
  anchorRef: RefObject<HTMLElement | null>,
  active: boolean,
  partialLength: number,
  revisionKey: string,
): CaretAnchor | null {
  const [anchor, setAnchor] = useState<CaretAnchor | null>(null)

  useLayoutEffect(() => {
    if (!active) {
      setAnchor(null)
      return
    }
    const el = anchorRef.current
    if (!el) {
      setAnchor(null)
      return
    }

    const update = () => {
      const node = anchorRef.current
      if (!node) {
        setAnchor(null)
        return
      }
      const ta = findOwnerTextarea(node)
      if (ta) {
        const caret = ta.selectionStart ?? ta.value.length
        const wordStart = Math.max(0, caret - partialLength)
        const measured = measureTextareaIndex(ta, wordStart)
        if (measured) {
          setAnchor(measured)
          return
        }
      }
      // Fallback: top-left of the field.
      const r = node.getBoundingClientRect()
      setAnchor({ left: r.left, lineTop: r.top, lineBottom: r.top + Math.min(r.height, 24) })
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [anchorRef, active, partialLength, revisionKey])

  return anchor
}

/** Faded completion inline after the typed text (Gmail / iOS style). */
export function WritingAssistInlineGhost({
  text,
  ghost,
  className,
  style,
}: {
  text: string
  ghost: GhostSuggestion | null
  className?: string
  style?: GhostMirrorStyle
}) {
  if (!ghost?.suffix) return null

  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0 z-[3] box-border overflow-x-hidden overflow-y-hidden whitespace-pre-wrap break-words',
        className,
      )}
      style={style}
      aria-hidden
    >
      <span className="text-transparent">{text}</span>
      <span className="text-zinc-500/55">{ghost.suffix}</span>
    </div>
  )
}

/** Suggestions are stored lowercase; show them capitalized when the word being typed is. */
function matchTypedCase(word: string, partial: string): string {
  if (!partial || !word) return word
  const first = partial[0]!
  if (first !== first.toLowerCase() && first === first.toUpperCase()) {
    return word[0]!.toUpperCase() + word.slice(1)
  }
  return word
}

function SuggestionItem({
  candidate,
  displayWord,
  active,
  onPick,
  variant,
  interactive,
}: {
  candidate: GhostSuggestion
  displayWord: string
  active: boolean
  onPick: (candidate: GhostSuggestion) => void
  variant: SuggestionStyle
  interactive: boolean
}) {
  const word = displayWord

  const className = cn(
    ITEM_BASE,
    ITEM_SHAPE_BY_STYLE[variant],
    active ? ITEM_ACTIVE_BY_STYLE[variant] : ITEM_IDLE_BY_STYLE[variant],
    interactive ? 'cursor-pointer' : 'cursor-default',
  )

  const content = word

  if (!interactive) {
    return (
      <span role="option" aria-selected={active} className={className}>
        {content}
      </span>
    )
  }

  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      tabIndex={-1}
      title={word}
      // Keep focus + selection in the editor; the pick happens on click.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onPick(candidate)}
      className={className}
    >
      {content}
    </button>
  )
}

/** Compact horizontal bar of up to three word suggestions. */
export function WritingAssistPredictionStrip({
  candidates,
  activeIndex,
  partial = '',
  className,
  style,
  minCandidates = 2,
  onPick,
  barRef,
  variant: variantProp,
  theme: themeProp,
  interactive = true,
}: {
  candidates: GhostSuggestion[]
  activeIndex: number
  partial?: string
  className?: string
  style?: CSSProperties
  /** Show strip when candidate count reaches this (use 1 for strip-only fields). */
  minCandidates?: number
  onPick?: (candidate: GhostSuggestion) => void
  barRef?: RefObject<HTMLDivElement | null>
  /** Visual style. Defaults to the user's saved Visual setting. */
  variant?: SuggestionStyle
  /** Force light/dark (settings previews). Defaults to the app theme. */
  theme?: SuggestionTheme
  /** false renders static items (previews, no clicks / no focus handling). */
  interactive?: boolean
}) {
  const savedVariant = useSuggestionStyle()
  const appTheme = useAppSuggestionTheme()
  const variant = variantProp ?? savedVariant
  const theme = themeProp ?? appTheme

  if (candidates.length < minCandidates) return null

  const visible = candidates.slice(0, MAX_VISIBLE_CANDIDATES)

  return (
    <div
      ref={barRef}
      className={cn('flex w-max max-w-full items-center', className)}
      style={{ ...suggestionThemeVars(theme), ...style }}
      data-writing-assist-ui
      data-suggestion-style={variant}
      data-suggestion-theme={theme}
    >
      <div className={cn(BAR_BASE, BAR_BY_STYLE[variant])} role="listbox" aria-label="Word suggestions">
        {visible.map((candidate, i) => (
          <SuggestionItem
            key={`${candidate.word}-${i}`}
            candidate={candidate}
            displayWord={matchTypedCase(candidate.word, partial)}
            active={i === activeIndex}
            onPick={onPick ?? (() => {})}
            variant={variant}
            interactive={interactive}
          />
        ))}
      </div>
    </div>
  )
}

/**
 * Accepts a suggestion like Tab does (word + trailing space), applied through a native
 * input event so the field's own handlers run.
 */
function acceptSuffixIntoTextarea(
  el: HTMLTextAreaElement,
  suffix: string,
  suggest: (word: string) => CorrectionResult | null,
) {
  const start = el.selectionStart ?? el.value.length
  const end = el.selectionEnd ?? start
  const accepted = planGhostAccept(el.value, start, end, suffix, suggest)
  // Preferred: keeps Ctrl+Z working. Fallback: set the value and fire `input` ourselves.
  if (replaceTextareaTextUndoable(el, accepted.text, accepted.caret)) return
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
  if (setter) setter.call(el, accepted.text)
  else el.value = accepted.text
  el.setSelectionRange(accepted.caret, accepted.caret)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

function WritingAssistPredictionStripPortal({
  anchorRef,
  candidates,
  activeIndex,
  partial = '',
  anchorRevision = '',
  stripOffsetPx = 8,
  minCandidates = 2,
}: {
  anchorRef: RefObject<HTMLElement | null>
  candidates: GhostSuggestion[]
  activeIndex: number
  partial?: string
  anchorRevision?: string
  stripOffsetPx?: number
  minCandidates?: number
}) {
  const { registerSessionTokens, clearGhost, engine, enabled, ready } = useWritingAssistContext()
  const active = candidates.length >= minCandidates
  const visibleWords = candidates
    .slice(0, MAX_VISIBLE_CANDIDATES)
    .map((c) => c.word)
    .join('\0')
  const revisionKey = `${anchorRevision}:${activeIndex}:${partial}:${visibleWords}`
  const caret = useCaretAnchor(anchorRef, active, partial.length, revisionKey)
  const barRef = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Place near the word; flip below when there is no room above; clamp inside the viewport.
  useLayoutEffect(() => {
    const bar = barRef.current
    if (!caret || !bar) {
      setPos(null)
      return
    }
    const barW = bar.offsetWidth
    const barH = bar.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight

    const aboveTop = caret.lineTop - stripOffsetPx - barH
    const belowTop = caret.lineBottom + stripOffsetPx
    let top = aboveTop
    if (aboveTop < VIEWPORT_PAD) {
      top = belowTop
      if (belowTop + barH > vh - VIEWPORT_PAD) {
        top = Math.max(VIEWPORT_PAD, vh - VIEWPORT_PAD - barH)
      }
    }

    const left = Math.min(Math.max(VIEWPORT_PAD, caret.left - 4), Math.max(VIEWPORT_PAD, vw - VIEWPORT_PAD - barW))
    setPos((prev) => (prev && prev.left === left && prev.top === top ? prev : { left, top }))
  }, [caret, revisionKey, stripOffsetPx, mounted])

  const handlePick = useCallback(
    (candidate: GhostSuggestion) => {
      const ta = findOwnerTextarea(anchorRef.current)
      if (!ta || !candidate.suffix) return
      // Ignore a click on a bar computed for older text (suggestions update on a short debounce).
      if (getPartialWordAtCaret(ta.value, ta.selectionStart ?? ta.value.length) !== partial) return
      registerSessionTokens(candidate.suffix)
      clearGhost()
      const suggest = (word: string) => (enabled && ready && engine ? engine.suggestCorrection(word) : null)
      acceptSuffixIntoTextarea(ta, candidate.suffix, suggest)
      ta.focus({ preventScroll: true })
    },
    [anchorRef, partial, registerSessionTokens, clearGhost, engine, enabled, ready],
  )

  if (!mounted || !active || !caret) return null

  const style: CSSProperties = {
    position: 'fixed',
    left: pos?.left ?? 0,
    top: pos?.top ?? 0,
    maxWidth: Math.max(160, window.innerWidth - VIEWPORT_PAD * 2),
    zIndex: STRIP_Z_INDEX,
    // Measured invisibly first so the bar never flashes at the wrong spot.
    visibility: pos ? 'visible' : 'hidden',
  }

  return createPortal(
    <WritingAssistPredictionStrip
      barRef={barRef}
      candidates={candidates}
      activeIndex={activeIndex}
      partial={partial}
      style={style}
      minCandidates={minCandidates}
      onPick={handlePick}
    />,
    document.body,
  )
}

/** Inline ghost + optional multi-candidate strip. */
export function WritingAssistGhostUi({
  text,
  ghost,
  partial = '',
  candidates = [],
  candidateIndex = 0,
  mirrorClassName,
  mirrorStyle,
  stripOffsetPx = 8,
  showInlineGhost = true,
  minCandidatesForStrip = 2,
}: {
  text: string
  ghost: GhostSuggestion | null
  partial?: string
  candidates?: GhostSuggestion[]
  candidateIndex?: number
  mirrorClassName?: string
  mirrorStyle?: GhostMirrorStyle
  /** @deprecated Strip is portaled; offset is controlled by stripOffsetPx. */
  stripClassName?: string
  stripOffsetPx?: number
  /** Filled labels: strip above only — no faded suffix after the caret. */
  showInlineGhost?: boolean
  /** Use 1 for strip-only mode so a single suggestion still shows as a chip above. */
  minCandidatesForStrip?: number
}) {
  const anchorRef = useRef<HTMLDivElement>(null)

  if (text.length === 0) return null
  const hasStrip = candidates.length >= minCandidatesForStrip
  if (showInlineGhost) {
    if (!ghost?.suffix) return null
  } else if (!hasStrip && !ghost?.suffix) {
    return null
  }

  const stripCandidates =
    candidates.length >= minCandidatesForStrip
      ? candidates
      : ghost?.suffix
        ? [ghost]
        : []

  return (
    <>
      <div ref={anchorRef} className="pointer-events-none absolute inset-0 z-[2]" aria-hidden />
      {showInlineGhost ? (
        <WritingAssistInlineGhost
          text={text}
          ghost={ghost}
          className={mirrorClassName}
          style={mirrorStyle}
        />
      ) : null}
      <WritingAssistPredictionStripPortal
        anchorRef={anchorRef}
        candidates={stripCandidates}
        activeIndex={candidateIndex}
        partial={partial}
        anchorRevision={text}
        stripOffsetPx={stripOffsetPx}
        minCandidates={minCandidatesForStrip}
      />
    </>
  )
}
