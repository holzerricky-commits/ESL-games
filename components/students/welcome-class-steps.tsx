'use client'

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { FileText, Sparkles } from 'lucide-react'
import { BookCoverMockupArt } from '@/components/books/book-cover-mockup-art'
import { CachedBookImage } from '@/components/books/cached-book-image'
import { WelcomeClassMascot } from '@/components/students/welcome-class-mascot'
import { bookCoverImageUrl } from '@/lib/books/book-cover-display'
import { ClassroomDeckPlan } from '@/components/students/classroom-deck-plan'
import type { ClassroomDeck, DeckRowTarget } from '@/lib/students/classroom-deck'
import {
  pickWelcomeTalkCloze,
  welcomeFlashcardImageUrl,
  welcomeWarmupLetterBlank,
  type WelcomePrepLetterMode,
  type WelcomeSoftWordTile,
} from '@/lib/students/learning-vault-view'
import { cn } from '@/lib/utils'
import './welcome-class-steps.css'

/** Desk landing, or warm-up word / sentence stages opened from it. */
export type WelcomeClassSurface = 'desk' | 'words' | 'sentence'
/** @deprecated Use WelcomeClassSurface */
export type WelcomeClassStep = WelcomeClassSurface
type Surface = WelcomeClassSurface
type Mood = 'watching' | 'anticipating' | 'correct' | 'incorrect'

export type WelcomeClassBook = {
  bookTitle: string
  unitLabel?: string
  lessonLabel?: string
  lastStopLabel?: string
  imagePath?: string
  filePath: string
}

export type WelcomeExtraPracticeLine = {
  title: string
  stillToTry: number
  onOpen: () => void
}

function firstName(name: string | null | undefined): string | null {
  const trimmed = name?.trim()
  if (!trimmed) return null
  return trimmed.split(/\s+/)[0] || trimmed
}

/** Hidden caption keeps the first and last letter, with the middle letters blank. */
export function welcomeStepLetterMask(word: string): string {
  const trimmed = word.trim()
  if (!trimmed) return '___'
  const chars = [...trimmed]
  const letterIndexes = chars
    .map((ch, index) => (/[A-Za-z]/.test(ch) ? index : -1))
    .filter((index) => index >= 0)
  const first = letterIndexes[0]
  const last = letterIndexes[letterIndexes.length - 1]
  const parts = chars.map((ch, index) => {
    if (/\s/.test(ch)) return ' '
    if (!/[A-Za-z]/.test(ch)) return ch
    if (letterIndexes.length <= 2 || index === first || index === last) return ch
    return '_'
  })
  return parts.join(' ').replace(/ +/g, ' ').trim()
}

export function ClassroomWelcomeSteps({
  exitHref,
  onExit,
  exitLabel = 'Exit',
  onOpenBook,
  canOpenBook,
  opening = false,
  studentName = null,
  showFirstClassWelcome = false,
  softWords = [],
  todayLine = null,
  book = null,
  surface = 'desk',
  onSurfaceChange,
  editable = false,
  letterMode = 'some',
  showChinese = true,
  vaultWords = [],
  onWelcomePrepChange,
  extraPractice = null,
  deck = null,
  onOpenDeckTarget,
}: {
  /** Real plan + last-class outcomes. When absent the flat `todayLine` is shown. */
  deck?: ClassroomDeck | null
  onOpenDeckTarget?: (target: DeckRowTarget) => void
  exitHref: string
  onExit?: () => void
  exitLabel?: string
  onOpenBook: () => void
  canOpenBook: boolean
  opening?: boolean
  studentName?: string | null
  showFirstClassWelcome?: boolean
  softWords?: readonly WelcomeSoftWordTile[]
  todayLine?: string | null
  book?: WelcomeClassBook | null
  surface?: Surface
  onSurfaceChange?: (surface: Surface) => void
  editable?: boolean
  letterMode?: WelcomePrepLetterMode
  showChinese?: boolean
  vaultWords?: readonly WelcomeSoftWordTile[]
  onWelcomePrepChange?: (next: {
    wordKeys: string[]
    letterMode: WelcomePrepLetterMode
    showChinese: boolean
  }) => void
  extraPractice?: WelcomeExtraPracticeLine | null
}) {
  const cards = softWords.filter((tile) => tile.word.trim())
  const cloze = cards.length > 0 ? pickWelcomeTalkCloze(cards) : null
  const hasRealWords = cards.length > 0
  const hasWordsStage = hasRealWords || editable
  const hasSentence = cloze != null
  const showWarmupLink = editable || hasRealWords || hasSentence
  const [localSurface, setLocalSurface] = useState<Surface>(surface)
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [enlargedKey, setEnlargedKey] = useState<string | null>(null)
  const [flipped, setFlipped] = useState(false)
  const [swapKey, setSwapKey] = useState<string | null>(null)
  const enlarged = cards.find((card) => (card.wordKey || card.word) === enlargedKey) ?? null

  useEffect(() => {
    if (!enlargedKey) return
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setEnlargedKey(null)
      setFlipped(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enlargedKey])

  function currentWordKeys() {
    return cards.map((card) => card.wordKey || card.word).filter(Boolean)
  }

  function savePrep(next: {
    wordKeys?: string[]
    letterMode?: WelcomePrepLetterMode
    showChinese?: boolean
  }) {
    onWelcomePrepChange?.({
      wordKeys: next.wordKeys ?? currentWordKeys(),
      letterMode: next.letterMode ?? letterMode,
      showChinese: next.showChinese ?? showChinese,
    })
  }

  function cardHint(word: string, open: boolean) {
    if (open) return word
    if (letterMode === 'none') return welcomeWarmupLetterBlank(word)
    return welcomeStepLetterMask(word)
  }
  const [selectedWord, setSelectedWord] = useState('')
  const [feedback, setFeedback] = useState('')
  const [mood, setMood] = useState<Mood>('watching')
  const headingRefs = useRef<Partial<Record<Surface, HTMLElement | null>>>({})
  const mascotRef = useRef<HTMLDivElement>(null)
  const skipFocus = useRef(true)

  function clampSurface(requested: Surface): Surface {
    if (requested === 'words' && !hasWordsStage) return hasSentence ? 'sentence' : 'desk'
    if (requested === 'sentence' && !hasSentence) return hasWordsStage ? 'words' : 'desk'
    return requested
  }

  const currentSurface = clampSurface(onSurfaceChange ? surface : localSurface)

  useEffect(() => {
    if (skipFocus.current) {
      skipFocus.current = false
      return
    }
    headingRefs.current[currentSurface]?.focus({ preventScroll: true })
  }, [currentSurface])

  function showSurface(next: Surface) {
    const resolved = clampSurface(next)
    if (onSurfaceChange) onSurfaceChange(resolved)
    else setLocalSurface(resolved)
  }

  function openWarmup() {
    if (hasWordsStage) showSurface('words')
    else if (hasSentence) showSurface('sentence')
  }

  function returnToDesk() {
    showSurface('desk')
  }

  function openBook() {
    if (!canOpenBook || opening) return
    onOpenBook()
  }

  function onSentenceMove(event: PointerEvent<HTMLElement>) {
    const mascot = mascotRef.current
    if (!mascot) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || event.pointerType === 'touch') return
    const rect = mascot.getBoundingClientRect()
    const x = (event.clientX - (rect.left + rect.width / 2)) / Math.max(window.innerWidth / 2, 1)
    const y = (event.clientY - (rect.top + rect.height / 2)) / Math.max(window.innerHeight / 2, 1)
    mascot.style.setProperty('--gaze-x', `${Math.max(-3.2, Math.min(3.2, x * 5))}px`)
    mascot.style.setProperty('--gaze-y', `${Math.max(-2, Math.min(2, y * 3.2))}px`)
    mascot.style.setProperty('--look', `${Math.max(-2.4, Math.min(2.4, x * 3))}deg`)
  }

  function onSentenceLeave() {
    const mascot = mascotRef.current
    if (!mascot) return
    mascot.style.removeProperty('--gaze-x')
    mascot.style.removeProperty('--gaze-y')
    mascot.style.removeProperty('--look')
  }

  const displayName = firstName(studentName)
  const greeting = displayName
    ? showFirstClassWelcome
      ? `Welcome, ${displayName}.`
      : `Welcome back, ${displayName}.`
    : showFirstClassWelcome
      ? 'Welcome.'
      : 'Welcome back.'
  const bookTitle = book?.bookTitle?.trim() || null
  const placeBits = book
    ? [book.lessonLabel, book.lastStopLabel].map((part) => part?.trim()).filter(Boolean)
    : []
  // Keep one short place line; fall back to unit if lesson/page are missing.
  const placeLine =
    placeBits.length > 0
      ? placeBits.join(' · ')
      : book?.unitLabel?.trim() || null
  const coverLabel = bookTitle || 'Book'
  const trimmedToday = todayLine?.trim() || null
  const onWarmup = currentSurface === 'words' || currentSurface === 'sentence'
  const backTarget: Surface | null =
    currentSurface === 'sentence' ? (hasWordsStage ? 'words' : 'desk') : currentSurface === 'words' ? 'desk' : null

  const exitInner: ReactNode = (
    <>
      <span aria-hidden="true">←</span> {onExit ? exitLabel : 'Exit'}
    </>
  )

  return (
    <div className="welcome-class" aria-label="Classroom desk">
      <header className="welcome-class-topbar">
        {onExit ? (
          <button type="button" className="welcome-class-exit" onClick={onExit} aria-label={exitLabel}>
            {exitInner}
          </button>
        ) : (
          <Link href={exitHref} className="welcome-class-exit" aria-label="Exit lesson screen">
            {exitInner}
          </Link>
        )}
        <div id="welcome-desk-timer-center" className="welcome-class-timer-center" />
        <div id="welcome-desk-timer-actions" className="welcome-class-timer-actions" />
      </header>

      <div className="welcome-class-stage">
        <section
          className={cn('welcome-class-step welcome-class-desk', currentSurface === 'desk' && 'is-active')}
          aria-labelledby="welcome-class-heading"
          aria-hidden={currentSurface !== 'desk'}
          inert={currentSurface !== 'desk'}
        >
          <div className="welcome-class-desk-body">
            <div className="welcome-class-desk-intro">
              <h1
                className="welcome-class-step-heading welcome-class-heading"
                id="welcome-class-heading"
                tabIndex={-1}
                ref={(node) => {
                  headingRefs.current.desk = node
                }}
              >
                {greeting}
              </h1>
              {deck ? (
                <ClassroomDeckPlan deck={deck} onOpenTarget={onOpenDeckTarget} />
              ) : trimmedToday ? (
                <p className="welcome-class-today-line">{trimmedToday}</p>
              ) : null}
            </div>
            <div className="welcome-class-lesson">
              {book ? (
                <div className="welcome-class-book" role="img" aria-label={`${coverLabel} book cover`}>
                  {book.imagePath ? (
                    <CachedBookImage src={bookCoverImageUrl(book.imagePath)} className="welcome-class-book-art" />
                  ) : (
                    <BookCoverMockupArt filePath={book.filePath} pageNumber={1} label={book.bookTitle} />
                  )}
                </div>
              ) : (
                <div className="welcome-class-book welcome-class-book--empty" role="img" aria-label="No book assigned">
                  No book assigned
                </div>
              )}
              <div className="welcome-class-lesson-copy">
                {bookTitle ? <p className="welcome-class-book-title">{bookTitle}</p> : null}
                {placeLine ? <p className="welcome-class-book-subtitle">{placeLine}</p> : null}
                <button
                  className="welcome-class-pill welcome-class-continue"
                  type="button"
                  disabled={!canOpenBook || opening}
                  onClick={openBook}
                >
                  {opening ? 'Opening…' : 'Continue'}
                </button>
              </div>
            </div>
            {showWarmupLink || extraPractice ? (
              <div className="welcome-class-doors" aria-label="Class doors">
                {showWarmupLink ? (
                  <button className="welcome-class-door" type="button" onClick={openWarmup}>
                    <Sparkles className="welcome-class-door-icon" aria-hidden />
                    <span className="welcome-class-door-label">Warm-up</span>
                  </button>
                ) : null}
                {extraPractice ? (
                  <button className="welcome-class-door" type="button" onClick={extraPractice.onOpen}>
                    <FileText className="welcome-class-door-icon" aria-hidden />
                    <span className="welcome-class-door-label">Extra practice</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        {hasWordsStage ? (
          <section
            className={cn('welcome-class-step welcome-class-words', currentSurface === 'words' && 'is-active')}
            aria-labelledby="welcome-class-words-heading"
            aria-hidden={currentSurface !== 'words'}
            inert={currentSurface !== 'words'}
          >
            <div className="welcome-class-mascot" aria-hidden="true">
              <WelcomeClassMascot />
            </div>
            <h2
              className="welcome-class-step-heading welcome-class-small-label"
              id="welcome-class-words-heading"
              tabIndex={-1}
              ref={(node) => {
                headingRefs.current.words = node
              }}
            >
              Warm-up
            </h2>
            {editable ? (
              <div className="welcome-class-prep-options" aria-label="Card display">
                <button
                  type="button"
                  className={cn('welcome-class-chip', letterMode === 'none' && 'is-on')}
                  aria-pressed={letterMode === 'none'}
                  onClick={() => savePrep({ letterMode: 'none' })}
                >
                  No letters
                </button>
                <button
                  type="button"
                  className={cn('welcome-class-chip', letterMode === 'some' && 'is-on')}
                  aria-pressed={letterMode === 'some'}
                  onClick={() => savePrep({ letterMode: 'some' })}
                >
                  Some letters
                </button>
                <button
                  type="button"
                  className={cn('welcome-class-chip', showChinese && 'is-on')}
                  aria-pressed={showChinese}
                  onClick={() => savePrep({ showChinese: !showChinese })}
                >
                  {showChinese ? 'Chinese on' : 'Chinese off'}
                </button>
              </div>
            ) : null}
            <div className="welcome-class-cards" aria-label="Warm-up words">
              {cards.map((card) => {
                const key = card.wordKey || card.word
                const open = Boolean(revealed[key])
                const imageUrl = welcomeFlashcardImageUrl(card.imageUrl)
                const mask = cardHint(card.word, open)
                return (
                  <div key={key} className="welcome-class-card-slot">
                    <button
                      className={cn('welcome-class-card', !imageUrl && 'welcome-class-card--word-only')}
                      type="button"
                      aria-pressed={open}
                      aria-label={`Enlarge ${open ? card.word : mask}`}
                      onClick={() => {
                        setEnlargedKey(key)
                        setFlipped(false)
                      }}
                    >
                      {imageUrl ? (
                        <span className="welcome-class-card-art" aria-hidden="true">
                          {/* eslint-disable-next-line @next/next/no-img-element -- vault flashcard art */}
                          <img src={imageUrl} alt="" />
                        </span>
                      ) : null}
                      <span className="welcome-class-card-copy">
                        <span className={cn('welcome-class-card-word', !open && 'is-masked')}>
                          {mask}
                        </span>
                        {showChinese && card.chinese ? (
                          <span className="welcome-class-translation" lang="zh-Hans" aria-hidden={!open}>
                            {card.chinese}
                          </span>
                        ) : null}
                      </span>
                    </button>
                    {editable ? (
                      <button
                        type="button"
                        className="welcome-class-change"
                        onClick={() => setSwapKey(key)}
                      >
                        Change
                      </button>
                    ) : null}
                  </div>
                )
              })}
              {editable && cards.length < 3
                ? Array.from({ length: 3 - cards.length }, (_, index) => (
                    <div key={`empty-${index}`} className="welcome-class-card-slot">
                      <div className="welcome-class-card welcome-class-card--word-only" aria-hidden="true">
                        <span className="welcome-class-card-copy">
                          <span className="welcome-class-card-word is-masked">___</span>
                        </span>
                      </div>
                      <button
                        type="button"
                        className="welcome-class-change"
                        onClick={() => setSwapKey(`empty-${index}`)}
                      >
                        Change
                      </button>
                    </div>
                  ))
                : null}
            </div>
            {editable && swapKey ? (
              <div className="welcome-class-swap" role="dialog" aria-label="Choose a card">
                <div className="welcome-class-swap-list">
                  {vaultWords.map((option) => {
                    const used = cards.some(
                      (card) => (card.wordKey || card.word) === option.wordKey && (card.wordKey || card.word) !== swapKey,
                    )
                    return (
                      <button
                        key={option.wordKey}
                        type="button"
                        className="welcome-class-chip"
                        disabled={used}
                        onClick={() => {
                          const keys = currentWordKeys()
                          const index = keys.indexOf(swapKey)
                          if (index >= 0) keys[index] = option.wordKey
                          else if (keys.length < 3) keys.push(option.wordKey)
                          savePrep({ wordKeys: keys })
                          setSwapKey(null)
                        }}
                      >
                        {option.word}
                      </button>
                    )
                  })}
                </div>
                <button type="button" className="welcome-class-change" onClick={() => setSwapKey(null)}>
                  Cancel
                </button>
              </div>
            ) : null}
            <button
              className="welcome-class-pill"
              type="button"
              onClick={() => (hasSentence ? showSurface('sentence') : returnToDesk())}
            >
              {hasSentence ? 'Use them' : 'Back to desk'}
            </button>
          </section>
        ) : null}

        {hasSentence && cloze ? (
          <section
            className={cn('welcome-class-step welcome-class-sentence', currentSurface === 'sentence' && 'is-active')}
            aria-labelledby="welcome-class-sentence-heading"
            aria-hidden={currentSurface !== 'sentence'}
            inert={currentSurface !== 'sentence'}
            onPointerMove={onSentenceMove}
            onPointerLeave={onSentenceLeave}
          >
            <div
              ref={mascotRef}
              className="welcome-class-mascot"
              data-mood={mood}
              aria-hidden="true"
            >
              <WelcomeClassMascot />
            </div>
            <h2
              className="welcome-class-step-heading welcome-class-sentence-heading"
              id="welcome-class-sentence-heading"
              tabIndex={-1}
              ref={(node) => {
                headingRefs.current.sentence = node
              }}
            >
              {cloze.before}
              <button
                className="welcome-class-blank"
                type="button"
                aria-label={selectedWord ? `${selectedWord}. Clear selected word` : 'Empty blank. Choose a word below.'}
                onClick={() => {
                  setSelectedWord('')
                  setFeedback('')
                  setMood('watching')
                }}
              >
                {selectedWord}
              </button>
              {cloze.after}
            </h2>
            <div className="welcome-class-chips" aria-label="Choose a word for the sentence">
              {cards.map((card) => (
                <button
                  key={card.wordKey || card.word}
                  className="welcome-class-chip"
                  type="button"
                  aria-pressed={selectedWord === card.word}
                  onClick={() => {
                    setSelectedWord(card.word)
                    setFeedback('')
                    setMood('anticipating')
                  }}
                >
                  {card.word}
                </button>
              ))}
            </div>
            <p className="welcome-class-feedback" role="status" aria-live="polite">
              {feedback}
            </p>
            <div className="welcome-class-answer-actions">
              <button
                className="welcome-class-pill welcome-class-check"
                type="button"
                disabled={!selectedWord}
                onClick={() => {
                  if (!selectedWord) return
                  const correct = selectedWord.trim().toLowerCase() === cloze.word.trim().toLowerCase()
                  setFeedback(correct ? `That’s right — ${cloze.word}.` : 'Not quite. Try another word.')
                  setMood(correct ? 'correct' : 'incorrect')
                }}
              >
                Check
              </button>
              <button className="welcome-class-pill" type="button" onClick={returnToDesk}>
                Back to desk
              </button>
            </div>
          </section>
        ) : null}
      </div>

      {enlarged ? (
        <div className="welcome-class-enlarge" role="dialog" aria-modal="true" aria-label={`${enlarged.word} card`}>
          <button
            type="button"
            className={cn('welcome-class-enlarge-card', flipped && 'is-flipped')}
            onClick={() => setFlipped((value) => !value)}
            aria-label={flipped ? 'Show front' : 'Show back'}
          >
            {flipped ? (
              <span className="welcome-class-enlarge-face">
                <span className="welcome-class-enlarge-word">{enlarged.word}</span>
                {enlarged.chinese ? (
                  <span className="welcome-class-enlarge-zh" lang="zh-Hans">
                    {enlarged.chinese}
                  </span>
                ) : null}
                {enlarged.sentence ? <span className="welcome-class-enlarge-line">{enlarged.sentence}</span> : null}
                {enlarged.meaning ? <span className="welcome-class-enlarge-line">{enlarged.meaning}</span> : null}
              </span>
            ) : (
              <span className="welcome-class-enlarge-face">
                {welcomeFlashcardImageUrl(enlarged.imageUrl) ? (
                  // eslint-disable-next-line @next/next/no-img-element -- vault flashcard art
                  <img src={welcomeFlashcardImageUrl(enlarged.imageUrl)} alt="" />
                ) : null}
                <span className="welcome-class-enlarge-word">
                  {cardHint(enlarged.word, Boolean(revealed[enlarged.wordKey || enlarged.word]))}
                </span>
                {showChinese && enlarged.chinese && revealed[enlarged.wordKey || enlarged.word] ? (
                  <span className="welcome-class-enlarge-zh" lang="zh-Hans">
                    {enlarged.chinese}
                  </span>
                ) : null}
              </span>
            )}
          </button>
          <div className="welcome-class-enlarge-actions">
            <button
              type="button"
              className="welcome-class-pill"
              onClick={() => {
                const key = enlarged.wordKey || enlarged.word
                setRevealed((prev) => ({ ...prev, [key]: !prev[key] }))
                setFlipped(false)
              }}
            >
              {revealed[enlarged.wordKey || enlarged.word] ? 'Hide word' : 'Reveal word'}
            </button>
            <button type="button" className="welcome-class-pill" onClick={() => setFlipped((value) => !value)}>
              Flip
            </button>
            <button
              type="button"
              className="welcome-class-pill"
              onClick={() => {
                setEnlargedKey(null)
                setFlipped(false)
              }}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}

      <button
        className="welcome-class-back"
        type="button"
        hidden={!onWarmup}
        onClick={() => {
          if (backTarget != null) showSurface(backTarget)
        }}
      >
        Back
      </button>
    </div>
  )
}
