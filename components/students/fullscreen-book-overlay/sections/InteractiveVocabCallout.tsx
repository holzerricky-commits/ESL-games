'use client'

import { useEffect, useRef } from 'react'
import { Volume2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type InteractiveVocabCalloutModel = {
  wordId: string
  word: string
  definition: string
  pdfPage: number
  x: number
  y: number
  w: number
  h: number
}

type InteractiveVocabCalloutProps = {
  callout: InteractiveVocabCalloutModel
  pageWidthPx: number
  pageHeightPx: number
  onDismiss?: () => void
  onSpeak?: () => void
  onOpenCard?: () => void
}

/**
 * Compact meaning chip anchored to a vocab tap hit (page-normalized coords).
 * Prefers above the word; flips below when the word is near the top of the page.
 */
export function InteractiveVocabCallout({
  callout,
  pageWidthPx,
  pageHeightPx,
  onDismiss,
  onSpeak,
  onOpenCard,
}: InteractiveVocabCalloutProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const placeAbove = callout.y > 0.18
  const centerX = (callout.x + callout.w / 2) * 100
  const anchorTop = placeAbove ? callout.y * 100 : (callout.y + callout.h) * 100

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onDismiss?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDismiss])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current
      if (!root) return
      if (event.target instanceof Node && root.contains(event.target)) return
      onDismiss?.()
    }
    // Next tick so the opening click does not immediately dismiss.
    const timer = window.setTimeout(() => {
      window.addEventListener('pointerdown', onPointerDown, true)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [onDismiss, callout.wordId])

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[43]"
      style={{ width: pageWidthPx, height: pageHeightPx }}
    >
      <div
        ref={rootRef}
        role="dialog"
        aria-label={`Vocabulary: ${callout.word}`}
        className={cn(
          'pointer-events-auto absolute z-[44] w-[min(16rem,calc(100%-1rem))] -translate-x-1/2 rounded-lg border border-[#3f3f46] bg-[#18181b]/95 px-3 py-2.5 text-left shadow-lg backdrop-blur-sm',
          placeAbove ? '-translate-y-[calc(100%+0.4rem)]' : 'translate-y-[0.4rem]',
        )}
        style={{
          left: `${Math.min(92, Math.max(8, centerX))}%`,
          top: `${anchorTop}%`,
        }}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold capitalize leading-tight text-[#f4f4f5]">{callout.word}</p>
            {callout.definition.trim() ? (
              <p className="text-xs leading-relaxed text-[#a1a1aa]">{callout.definition.trim()}</p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Dismiss"
            className="shrink-0 rounded-md p-1 text-[#71717a] hover:bg-white/5 hover:text-[#f4f4f5]"
            onClick={() => onDismiss?.()}
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {onSpeak ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 gap-1 px-2 text-xs text-[#a1a1aa] hover:bg-white/5 hover:text-[#f4f4f5]"
              onClick={() => onSpeak()}
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden />
              Hear
            </Button>
          ) : null}
          {onOpenCard ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-7 px-2.5 text-xs"
              onClick={() => onOpenCard()}
            >
              Open card
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
