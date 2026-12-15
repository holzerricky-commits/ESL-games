'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import {
  BookMarked,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  Languages,
  Loader2,
  Volume2,
  type LucideIcon,
} from 'lucide-react'
import {
  CHINESE_SPEECH_INSTALL_HINT,
  CHINESE_SPEECH_INSTALL_HINT_SHORT,
  speakChinese,
  speakEnglish,
  warmSpeechVoices,
} from '@/lib/audio/speak-text'
import { useSpeechVoiceReady } from '@/lib/audio/use-speech-voice-ready'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  contextFromWindowSelection,
  fetchTranslation,
  type TranslationResult,
} from '@/lib/translate/translate-client'
import { toast } from 'sonner'
import { focusBookOverlayCanvasSink } from '@/lib/books/book-overlay-keyboard-guards'
import { ClassToolDrawerShell } from '@/components/students/fullscreen-book-overlay/sections/ClassToolDrawerShell'
import { getReliableImageUrl } from '@/lib/helpers'

const ICON_BTN =
  'flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#71717a] transition-colors hover:bg-white/5 hover:text-[#f4f4f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#71717a] disabled:pointer-events-none disabled:opacity-40'

const TEXT_ACTION =
  'inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-[#a1a1aa] transition-colors hover:text-[#f4f4f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#71717a] disabled:pointer-events-none disabled:opacity-40'

const ALT_CHINESE =
  'cursor-pointer text-left text-[1.35rem] font-semibold leading-snug text-[#e4e4e7] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#71717a]'

const PICK_PULSE = 'opacity-60'
const PICK_PULSE_MS = 240

const SCROLLBAR = cn(
  '[scrollbar-width:thin] [scrollbar-color:#52525b_transparent]',
  '[&::-webkit-scrollbar]:w-1.5',
  '[&::-webkit-scrollbar-track]:bg-transparent',
  '[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#52525b]',
)

const EMPTY_FEATURE_ICON =
  'flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/[0.05] text-white/45'

const EMPTY_FEATURES: ReadonlyArray<{
  icon: LucideIcon
  title: string
  description: string
}> = [
  {
    icon: Languages,
    title: 'Translate words',
    description: 'Get translations and alternative meanings.',
  },
  {
    icon: Volume2,
    title: 'Listen and learn',
    description: 'Hear pronunciation and see examples.',
  },
  {
    icon: BookmarkPlus,
    title: 'Build vocabulary',
    description: 'Save words or add translations to the book.',
  },
]

function TranslateEmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 pb-10">
      <div className="flex w-full max-w-[15.5rem] flex-col items-center gap-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-white/[0.05]">
          <Languages className="h-4 w-4 text-white/45" aria-hidden />
        </div>
        <div className="flex flex-col items-center gap-1.5 text-center">
          <p className="text-[14px] font-medium leading-snug text-[#e4e4e7]">
            Vocabulary assistant
          </p>
          <p className="text-[12px] leading-relaxed text-[#71717a]">
            Look up words, understand their meaning, and build vocabulary while teaching.
          </p>
        </div>
        <ul className="mt-1 flex w-full flex-col gap-3">
          {EMPTY_FEATURES.map(({ icon: Icon, title, description }) => (
            <li key={title} className="flex items-start gap-2.5">
              <span className={EMPTY_FEATURE_ICON}>
                <Icon className="h-3.5 w-3.5" aria-hidden />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-[12px] font-medium leading-snug text-[#d4d4d8]">{title}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#71717a]">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function TranslateLoadingState() {
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-2 px-4 pb-10 text-[#71717a]"
      aria-busy="true"
    >
      <Loader2 className="h-5 w-5 animate-spin text-white/50" aria-hidden />
      <p className="text-[12px] leading-snug">Looking up…</p>
    </div>
  )
}

function TranslateErrorState({
  message,
  onRetry,
  canRetry,
}: {
  message: string
  onRetry: () => void
  canRetry: boolean
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-10 text-center">
      <p className="max-w-[14rem] text-[13px] leading-relaxed text-[#a1a1aa]" role="status">
        {message}
      </p>
      <button
        type="button"
        className="cursor-pointer text-[12px] font-medium text-[#d4d4d8] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#71717a] disabled:pointer-events-none disabled:opacity-40"
        onClick={onRetry}
        disabled={!canRetry}
      >
        Try again
      </button>
    </div>
  )
}

type TranslateToolPanelProps = {
  open: boolean
  onClose: () => void
  /** When set, Place copies Chinese and starts tap-to-place on the spread. */
  onPlaceText?: (text: string) => void
  /** When set, clicking the picture starts tap-to-place on the book or board. */
  onPlaceImage?: (url: string, alt: string) => void
  /** Save into LESSON VAULT for the page's lesson (not the old saved-words list). */
  onSaveToVault?: (input: {
    word: string
    chinese: string
    exampleEn?: string
    imageUrl?: string
  }) => void
}

export function TranslateToolPanel({
  open,
  onClose,
  onPlaceText,
  onPlaceImage,
  onSaveToVault,
}: TranslateToolPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const keepSearchFocusRef = useRef(true)
  const openedAtRef = useRef(0)
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<TranslationResult | null>(null)
  const [resultImageUrl, setResultImageUrl] = useState('')
  const [resolvedImageUrl, setResolvedImageUrl] = useState('')
  const [imageLoading, setImageLoading] = useState(false)
  const [savingWord, setSavingWord] = useState(false)
  const [pickPulse, setPickPulse] = useState<string | null>(null)
  const [alternativesOpen, setAlternativesOpen] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const pickPulseTimerRef = useRef<number | null>(null)
  const clientCacheRef = useRef<Map<string, TranslationResult>>(new Map())
  const imageVariantRef = useRef(0)
  const enReady = useSpeechVoiceReady('en')
  const zhReady = useSpeechVoiceReady('zh')

  const focusSearchInput = useCallback((): boolean => {
    if (!keepSearchFocusRef.current) return false
    const input =
      inputRef.current ??
      (typeof document !== 'undefined'
        ? document.querySelector<HTMLInputElement>(
            '[data-class-tool-drawer]:not([inert]) [data-translate-search]',
          )
        : null)
    if (!input || input.disabled) return false
    if (document.activeElement !== input) {
      input.focus({ preventScroll: true })
    }
    return document.activeElement === input
  }, [])

  // Clear draft/error only while closed — never during the open-focus pass.
  useEffect(() => {
    if (open) return
    setDraft('')
    setLookupError(null)
  }, [open])

  useLayoutEffect(() => {
    if (!open) {
      keepSearchFocusRef.current = false
      const input = inputRef.current
      if (input && document.activeElement === input) input.blur()
      return
    }

    keepSearchFocusRef.current = true
    openedAtRef.current = performance.now()
    warmSpeechVoices()

    // Retry until focus sticks — canvas sink / aria-hidden / toolbar click often steal it once.
    const delays = [0, 16, 32, 64, 120, 200, 350, 500, 700]
    const timers = delays.map((ms) => window.setTimeout(() => focusSearchInput(), ms))
    return () => {
      for (const t of timers) window.clearTimeout(t)
    }
  }, [focusSearchInput, open])

  useEffect(() => {
    if (!open) return

    const onPointerDown = (e: PointerEvent) => {
      const input = inputRef.current
      if (!input) return
      const target = e.target
      if (!(target instanceof Node)) return
      const drawer = input.closest('[data-class-tool-drawer]')
      if (drawer?.contains(target)) return
      // Opening click / toolbar — never cancel the open-focus window.
      if (
        target instanceof Element &&
        target.closest('[data-book-translate-anchor]')
      ) {
        return
      }
      if (performance.now() - openedAtRef.current < 700) {
        // Re-assert search focus if something else grabbed it during open.
        focusSearchInput()
        return
      }

      keepSearchFocusRef.current = false
      if (document.activeElement !== input) return
      input.blur()
      const typingField =
        target instanceof Element
          ? target.closest('input, textarea, select, [contenteditable="true"]')
          : null
      if (!typingField) focusBookOverlayCanvasSink()
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [focusSearchInput, open])

  const runTranslate = useCallback(async (raw: string) => {
    const text = raw.trim()
    if (!text) return
    const context = contextFromWindowSelection(text)

    setLoading(true)
    setLookupError(null)
    try {
      const outcome = await fetchTranslation(text, context, { cache: clientCacheRef.current })
      if (!outcome.ok) {
        // Keep last result; show the failure next to the field (not a fleeting toast).
        setLookupError(outcome.error)
        return
      }
      setLookupError(null)
      setResult(outcome.result)
      setAlternativesOpen(false)
      if (outcome.result.correctedFrom) {
        setDraft(outcome.result.source)
      }
      setResultImageUrl('')
      setResolvedImageUrl('')
      imageVariantRef.current = 0
    } finally {
      setLoading(false)
    }
  }, [])

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    void runTranslate(draft)
  }

  const requestResultImage = useCallback(async () => {
    if (!result) return
    const word = result.source.trim()
    if (!word) return
    const changing = Boolean(resultImageUrl)
    setImageLoading(true)
    try {
      if (changing) imageVariantRef.current += 1
      else imageVariantRef.current = 0

      // Fast Pixabay tag-rank only (no Gemini vision) so Image feels instant in class.
      const imageUrl = getReliableImageUrl(
        word,
        `translate-${imageVariantRef.current}`,
        'static',
        undefined,
        'Photo',
        changing ? resolvedImageUrl || undefined : undefined,
      )
      setResultImageUrl(imageUrl)
    } catch {
      setImageLoading(false)
    }
  }, [result, resultImageUrl, resolvedImageUrl])

  const pickChineseForPlacement = useCallback(
    (chinese: string) => {
      const text = chinese.trim()
      if (!text || !onPlaceText) return
      void navigator.clipboard.writeText(text).catch(() => {})
      setPickPulse(text)
      if (pickPulseTimerRef.current != null) window.clearTimeout(pickPulseTimerRef.current)
      pickPulseTimerRef.current = window.setTimeout(() => {
        pickPulseTimerRef.current = null
        setPickPulse(null)
      }, PICK_PULSE_MS)
      onPlaceText(text)
    },
    [onPlaceText],
  )

  const pickImageForPlacement = useCallback(() => {
    if (!result || !onPlaceImage) return
    const live = imageRef.current?.currentSrc?.trim()
    const url = (live || resolvedImageUrl || resultImageUrl).trim()
    if (!url) return
    setPickPulse(url)
    if (pickPulseTimerRef.current != null) window.clearTimeout(pickPulseTimerRef.current)
    pickPulseTimerRef.current = window.setTimeout(() => {
      pickPulseTimerRef.current = null
      setPickPulse(null)
    }, PICK_PULSE_MS)
    onPlaceImage(url, result.source)
  }, [onPlaceImage, resolvedImageUrl, result, resultImageUrl])

  const onResultImageLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const src = e.currentTarget.currentSrc || e.currentTarget.src
    try {
      const path = new URL(src, window.location.href).pathname
      if (path !== '/api/quiz-image') setResolvedImageUrl(src)
    } catch {
      if (src && !src.includes('/api/quiz-image')) setResolvedImageUrl(src)
    }
    setImageLoading(false)
  }

  useEffect(() => {
    return () => {
      if (pickPulseTimerRef.current != null) window.clearTimeout(pickPulseTimerRef.current)
    }
  }, [])

  const saveCurrentWord = useCallback(() => {
    if (!result) return
    if (!onSaveToVault) {
      toast.error('Open a lesson page to save words to the vault.')
      return
    }
    setSavingWord(true)
    try {
      onSaveToVault({
        word: result.source,
        chinese: result.chinese,
        exampleEn: result.exampleEn,
        imageUrl: resolvedImageUrl || resultImageUrl || undefined,
      })
    } finally {
      setSavingWord(false)
    }
  }, [onSaveToVault, result, resultImageUrl, resolvedImageUrl])

  const searchForm = (
    <form
      onSubmit={onSubmit}
      className="flex items-center gap-1 rounded-md bg-white/[0.05] px-2.5 select-text"
    >
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Search or enter an English word..."
        disabled={loading}
        data-translate-search=""
        className="h-9 min-w-0 flex-1 cursor-text border-0 bg-transparent px-0 text-[15px] text-[#f4f4f5] shadow-none outline-none placeholder:text-[#71717a] focus-visible:ring-0 md:text-[15px]"
        autoComplete="off"
        spellCheck={false}
      />
      {result && enReady ? (
        <button
          type="button"
          className={ICON_BTN}
          aria-label="Hear English"
          title="Hear English"
          onClick={() => {
            const text = result.source.trim() || draft.trim()
            if (!text) return
            if (!speakEnglish(text)) {
              toast.error('Speech is not available in this browser.')
            }
          }}
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
      <Button
        type="submit"
        size="sm"
        variant="ghost"
        disabled={loading || !draft.trim()}
        className="h-8 shrink-0 cursor-pointer px-2 text-[13px] font-semibold text-[#f4f4f5] hover:bg-white/5 hover:text-white"
      >
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : 'Go'}
      </Button>
    </form>
  )

  let body: ReactNode
  if (loading && !result) {
    body = <TranslateLoadingState />
  } else if (result) {
    body = (
      <div className={cn('min-h-0 flex-1 overflow-y-auto px-4 py-5 select-text', SCROLLBAR)}>
        {/* Hero — click Chinese to place */}
        <div className="flex items-start gap-2">
          {onPlaceText ? (
            <button
              type="button"
              className={cn(
                'min-w-0 cursor-pointer text-left text-[2.75rem] font-semibold leading-[1.1] tracking-tight text-[#fafafa] transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#71717a]',
                pickPulse === result.chinese.trim() && PICK_PULSE,
              )}
              title="Copy and place on the page"
              onClick={() => pickChineseForPlacement(result.chinese)}
            >
              {result.chinese}
            </button>
          ) : (
            <p className="min-w-0 text-[2.75rem] font-semibold leading-[1.1] tracking-tight text-[#fafafa]">
              {result.chinese}
            </p>
          )}
          {zhReady ? (
            <button
              type="button"
              className={cn(ICON_BTN, 'mt-2')}
              aria-label="Hear Chinese"
              title="Hear Chinese"
              onClick={() => {
                if (!speakChinese(result.chinese)) {
                  toast.error(CHINESE_SPEECH_INSTALL_HINT)
                }
              }}
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
        {result.pinyin ? (
          <p className="mt-1.5 text-[13px] leading-snug text-[#71717a]">{result.pinyin}</p>
        ) : null}
        {!zhReady ? (
          <p className="mt-1.5 text-[11px] leading-snug text-[#52525b]">{CHINESE_SPEECH_INSTALL_HINT_SHORT}</p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          {onPlaceText ? (
            <button
              type="button"
              className={cn(TEXT_ACTION, pickPulse === result.chinese.trim() && PICK_PULSE)}
              onClick={() => pickChineseForPlacement(result.chinese)}
            >
              <BookMarked className="h-3.5 w-3.5" aria-hidden />
              Place on book
            </button>
          ) : null}
          <button
            type="button"
            className={TEXT_ACTION}
            onClick={saveCurrentWord}
            disabled={savingWord || !onSaveToVault}
            title={onSaveToVault ? 'Save to lesson vault' : 'Open a lesson page to save to the vault'}
          >
            {savingWord ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden />
            )}
            Save
          </button>
          <button
            type="button"
            className={TEXT_ACTION}
            onClick={() => void requestResultImage()}
            disabled={imageLoading}
          >
            {imageLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <ImageIcon className="h-3.5 w-3.5" aria-hidden />
            )}
            {resultImageUrl ? 'Change image' : 'Image'}
          </button>
        </div>

        {resultImageUrl ? (
          (() => {
            const picture = (
              <>
                <img
                  ref={imageRef}
                  src={resultImageUrl}
                  alt={`Visual for ${result.source}`}
                  className="mx-auto block h-auto max-h-[280px] max-w-full rounded-md"
                  loading="eager"
                  draggable={false}
                  onLoad={onResultImageLoad}
                  onError={() => setImageLoading(false)}
                />
                {imageLoading ? (
                  <span className="absolute inset-0 flex items-center justify-center rounded-md bg-black/35">
                    <Loader2 className="h-5 w-5 animate-spin text-white" aria-hidden />
                  </span>
                ) : null}
              </>
            )
            const wrapClass = cn('relative mt-6', imageLoading && 'min-h-[120px]')
            if (!onPlaceImage) {
              return <div className={wrapClass}>{picture}</div>
            }
            return (
              <button
                type="button"
                className={cn(
                  wrapClass,
                  'mx-auto block max-w-full cursor-grab rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#71717a]',
                  pickPulse === (resolvedImageUrl || resultImageUrl) && PICK_PULSE,
                )}
                title="Place on the book or board"
                onClick={pickImageForPlacement}
                disabled={imageLoading}
              >
                {picture}
              </button>
            )
          })()
        ) : null}

        {result.exampleEn && result.exampleZh ? (
          <div className="mt-8">
            <p className="text-[11px] font-medium tracking-wide text-[#52525b]">Example</p>
            <p className="mt-3 text-[15px] leading-relaxed text-[#e4e4e7]">{result.exampleEn}</p>
            <p className="mt-1.5 text-[13px] leading-snug text-[#71717a]">{result.exampleZh}</p>
          </div>
        ) : null}

        {result.alternatives.length > 0 ? (
          <div className="mt-8">
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium tracking-wide text-[#52525b] transition-colors hover:text-[#a1a1aa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#71717a]"
              aria-expanded={alternativesOpen}
              onClick={() => setAlternativesOpen((v) => !v)}
            >
              {alternativesOpen ? (
                <ChevronDown className="h-3 w-3" aria-hidden />
              ) : (
                <ChevronRight className="h-3 w-3" aria-hidden />
              )}
              Other meanings
            </button>
            {alternativesOpen ? (
              <ul className="mt-4 space-y-7">
                {result.alternatives.map((alt, idx) => (
                  <li key={`${alt.chinese}-${alt.pinyin}-${idx}`}>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      {onPlaceText ? (
                        <button
                          type="button"
                          className={cn(
                            ALT_CHINESE,
                            pickPulse === alt.chinese.trim() && PICK_PULSE,
                          )}
                          title="Copy and place on the page"
                          onClick={() => pickChineseForPlacement(alt.chinese)}
                        >
                          {alt.chinese}
                        </button>
                      ) : (
                        <span className="text-[1.35rem] font-semibold leading-snug text-[#e4e4e7]">
                          {alt.chinese}
                        </span>
                      )}
                      {alt.pinyin ? (
                        <span className="text-[13px] text-[#71717a]">{alt.pinyin}</span>
                      ) : null}
                      {alt.partOfSpeech ? (
                        <span className="text-[11px] uppercase tracking-wide text-[#52525b]">
                          {alt.partOfSpeech}
                        </span>
                      ) : null}
                    </div>
                    {alt.exampleEn && alt.exampleZh ? (
                      <div className="mt-2">
                        <p className="text-[13px] leading-relaxed text-[#a1a1aa]">{alt.exampleEn}</p>
                        <p className="mt-1 text-[13px] leading-snug text-[#71717a]">{alt.exampleZh}</p>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    )
  } else if (lookupError) {
    body = (
      <TranslateErrorState
        message={lookupError}
        onRetry={() => void runTranslate(draft)}
        canRetry={Boolean(draft.trim()) && !loading}
      />
    )
  } else {
    body = <TranslateEmptyState />
  }

  return (
    <ClassToolDrawerShell
      open={open}
      onClose={onClose}
      title="Translate"
      icon={Languages}
      ariaLabel="Translate to Chinese"
      headerExtra={
        <div className="flex flex-col gap-1.5">
          {searchForm}
          {lookupError && result ? (
            <p className="px-0.5 text-[11px] leading-snug text-[#c4a4a4]" role="status">
              {lookupError}
            </p>
          ) : result?.correctedFrom ? (
            <p className="px-0.5 text-[11px] leading-snug text-[#52525b]">
              Corrected from &ldquo;{result.correctedFrom}&rdquo;
            </p>
          ) : null}
        </div>
      }
    >
      {body}
    </ClassToolDrawerShell>
  )
}
