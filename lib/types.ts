import type { BookLessonPartTag } from '@/lib/books/types'
import type { ClassPlanItem } from '@/lib/students/class-plan-item'
import type { HomeworkOutcome, HomeworkPolicy, HomeworkReviewQueueState } from '@/lib/students/homework'
import type {
  StudentEnglishLevel,
  StudentFocusArea,
  StudentLearningProgram,
  StudentObservation,
} from '@/lib/students/learning-profile'

export interface QuizQuestion {
  id: string
  questionText: string
  vocabularyWord: string
  /** Weighted higher for challenge sampling when enabled by teacher. */
  isPriority?: boolean
  /** Optional LLM literal stock-search phrase when no curated override exists. */
  imageSearchQuery?: string
  imageUrl: string
  mediaType?: 'static' | 'gif'
  imageStyle?: 'Photo' | 'Cartoon / Illustration' | '3D render'
  customImageUrl?: string
  /** Last resolved CDN URL after /api/quiz-image redirect; client-only, strip before save. */
  resolvedPreviewUrl?: string
}

/** Timed Challenge tier banks (easy / mid / hard). */
export type DifficultyTier = 'easy' | 'mid' | 'hard'

export interface Quiz {
  id: string
  name: string
  description: string
  /** Optional topic-series grouping (e.g. "Animals" with Part 1, Part 2...). */
  seriesId?: string
  seriesTitle?: string
  /** 1-based order inside a series. */
  partIndex?: number
  /** Optional display override for student-facing part title. */
  partLabel?: string
  /** Source quiz id when this part is created from an earlier part card. */
  sourceQuizId?: string
  /**
   * Per-tier question banks (Option A). When set, prefer `getQuizQuestionsForTier` for play.
   * Legacy saves used a single `questions` array (treated as mid on read).
   */
  questionsByTier?: Partial<Record<DifficultyTier, QuizQuestion[]>>
  /** @deprecated Use `questionsByTier`; kept for migration and older readers. */
  questions?: QuizQuestion[]
  coverImageUrl?: string
  coverImageMode?: 'auto' | 'manual'
  challengeQuestionCount: number // number of random questions used in challenge mode
  passThreshold: number // number of correct answers needed; 0 = all
  createdAt: string
  updatedAt: string
}

export interface StudentResult {
  id: string
  studentName: string
  quizId: string
  quizName: string
  score: number
  totalQuestions: number
  answers: { questionId: string; correct: boolean }[]
  completedAt: string
  /** Challenge mode only — which bank was played. */
  difficultyTier?: DifficultyTier
  /** Challenge mode — met quiz pass threshold for this run. */
  passedChallenge?: boolean
}

export type StudentClassStatus = 'planned' | 'prepared' | 'in_progress' | 'completed' | 'cancelled' | 'missed'

/** Bookmark captured when the teacher ends class (last viewed PDF page for that book). */
export interface ClassSessionBookmarkAtEnd {
  bookId: string
  pdfPage: number
  unitId?: string
}

export type BookSectionType = 'unit' | 'lesson' | 'part'

export interface StudentBookSectionRef {
  id: string
  type: BookSectionType
  bookId: string
  bookTitle: string
  unitId: string
  unitTitle: string
  lessonId?: string
  lessonTitle?: string
  partId?: string
  partTitle?: string
  title: string
  /** Resolved lesson-part kind when `type` is `part` (for display and light logic). */
  partStructureTag?: BookLessonPartTag
  /** Optional section page hints (display numbering) for notebook anchoring. */
  startPageHint?: number
  endPageHint?: number
}

export interface TeacherWeeklyScheduleConfig {
  workingDays: number[]
  startMinute: number
  endMinute: number
  slotMinutes: 30
  /**
   * Set after one-time migration: weekly slot dayOfWeek/startMinute are stored in the
   * assigned student’s IANA timezone (not the teacher’s device zone).
   */
  slotTimesAnchoredToStudentTz?: boolean
}

export interface WeeklySlotAssignment {
  id: string
  /**
   * Weekday in the assigned student’s timezone (0=Sun … 6=Sat).
   * UI still edits in the teacher’s device zone; persistence converts at save time.
   */
  dayOfWeek: number
  /** Minutes from midnight in the assigned student’s timezone. */
  startMinute: number
  /** Class length in minutes (presets 25/30/45/50/60 or custom). */
  durationMinutes: number
  studentId: string
  createdAt: string
  updatedAt: string
}

/** Skip or override auto-generation for one calendar date on a recurring weekly slot. */
export interface WeeklySlotException {
  id: string
  slotId: string
  /**
   * Calendar date YYYY-MM-DD of the original generated occurrence in the
   * assigned student’s (anchor) timezone.
   */
  localDate: string
  type: 'cancelled' | 'rescheduled'
  createdAt: string
  updatedAt: string
}

export interface StudentClassSession {
  id: string
  title: string
  scheduledFor: string
  durationMin: number
  status: StudentClassStatus
  goals: string[]
  activities: string[]
  plannedVocabulary: string[]
  /** Optional AI-generated vocabulary set linked to this class session. */
  vocabularySetId?: string
  vocabularySetStatus?: 'draft' | 'approved' | 'published'
  unitContextId?: string
  lessonContextId?: string
  selectedSection?: StudentBookSectionRef
  /** Source weekly schedule slot id when session is generated automatically. */
  sourceSlotId?: string
  /**
   * Per-class USD price in whole cents. Omitted = student’s normal rate.
   * `0` = gift (free). A positive value is this class’s price (discount or paid demo).
   */
  chargeUsdCents?: number
  /** Trial / demo class (new student or one-off trial). Independent of price. */
  demo?: boolean
  introducedWords: string[]
  practicedWords: string[]
  reviewedWords: string[]
  learnedWords: string[]
  vocabularyFeedback?: {
    tooEasy: number
    offTheme: number
    wrongSkillSupport: number
    editedMeaning: number
    removedWords: string[]
  }
  vocabularyReviewPlan?: Array<{
    word: string
    lastSeenAt: string
    intervalDays: number
    nextReviewAt: string
  }>
  practiceItems?: Array<{
    id: string
    type: 'meaning_match'
    word: string
    prompt: string
    choices: string[]
    correctChoiceIndex: number
    createdAt: string
  }>
  teacherNotes?: string
  /**
   * Canonical class plan rows (stable ids + status). Source of truth for planning,
   * end-of-class confirmation, and carry-over. Prefer this over `prepTimeBlocks`.
   */
  planItems?: ClassPlanItem[]
  /**
   * Compatibility projection of `planItems` for the existing prep outline UI.
   * When both are present after sanitize/save, `planItems` wins and this mirrors it.
   * @deprecated Prefer `planItems`; kept so Classes-tab prep editors keep working.
   */
  prepTimeBlocks?: Array<{
    id: string
    label: string
    minutes: number
    objective: string
    activityType: string
    teacherMoves?: string[]
    studentOutput?: string
    checkForUnderstanding?: string
  }>
  /** One-line AI summary shown above outline cards. */
  prepOutlineSummary?: string
  /** Teacher freeform notes — separate from the outline. */
  prepNotes?: string
  /** Lesson-part ids to skip this class only (not a book change). */
  prepSkippedPartIds?: string[]
  /** Prepared WELCOME opening cards for this class. */
  welcomePrep?: {
    wordKeys: string[]
    letterMode: 'none' | 'some'
    showChinese: boolean
  }
  /** AI / saved prep: what to focus on this class. */
  prepPriorities?: string[]
  /** AI / saved prep: concrete in-class activity ideas. */
  prepSuggestedActivities?: string[]
  /** AI / saved prep: when to pause and check understanding. */
  prepCheckpointMoments?: string[]
  /** AI / saved prep: words worth extra attention. */
  prepWordsToRevisit?: Array<{ word: string; reason: string }>
  /** AI / saved prep: level or support tweaks. */
  prepDifferentiationTips?: string[]
  /** AI / saved prep: homework or next-class carry-over. */
  prepCarryOver?: string[]
  /** Glanceable classroom-home goals (vocab / grammar / speaking / listening). */
  classroomHomeGoals?: {
    vocabulary?: string
    grammar?: string
    speaking?: string
    listening?: string
  }
  /** @deprecated Legacy flat prep text; use prepTimeBlocks when available. */
  aiPrepSummary?: string
  /** When the teacher tapped Start class (ISO). */
  classStartedAt?: string
  /**
   * Extra minutes past the original scheduled end (`scheduledFor + durationMin`).
   * Cap: 15. Used by the live countdown / grace / extend flow.
   */
  extendedMinutesTotal?: number
  /** When the teacher confirmed End class (ISO). */
  classEndedAt?: string
  /**
   * When the teacher finished this class from the end-of-class plan review.
   * Absent after hard auto-end, and absent on classes completed before this field existed.
   */
  planReviewCompletedAt?: string
  /**
   * Homework decision from the END CLASS dialog.
   * Absent after hard auto-end, and absent on classes finished before this field existed.
   * Absence means the choice was not recorded. It does not mean no homework.
   */
  homeworkOutcome?: HomeworkOutcome
  /** Short recap after class (separate from prep `teacherNotes`). */
  classEndNote?: string
  /**
   * Longer session log for this call: pages covered, what worked, plan for next time.
   * Distinct from `classEndNote` (one-line recap).
   */
  sessionNote?: string
  /** Teacher dismissed the optional “add a recap” prompt without adding text. */
  postClassRecapPromptDismissed?: boolean
  /** Auto line from end-of-class reading-check wrap (e.g. "Checks: 10/20 · 8 right"). */
  readingCheckWrapLine?: string
  /** Last-viewed PDF page at end class, per your bookmark rule. */
  bookmarkAtEnd?: ClassSessionBookmarkAtEnd
  createdAt: string
  updatedAt: string
}

/**
 * Active = on the main roster.
 * On break = pause still visible on Students + schedule rail.
 * Former = stopped; kept only on the Former shelf (history preserved).
 */
export type StudentRosterStatus = 'active' | 'on_break' | 'former'

/** In class shows as a class tab. Paused and finished stay on the student shelf. */
export type StudentBookAssignmentStatus = 'in_class' | 'paused' | 'finished'

export interface StudentRecord {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  /**
   * Roster visibility. Missing / unknown values are treated as active.
   * On break: off the main list, still on the schedule rail; profile data kept.
   * Former: off the schedule and everyday lists; kept under Former on Students.
   */
  rosterStatus?: StudentRosterStatus
  /** When the student was put on break (ISO). Cleared when restored or moved to former. */
  onBreakAt?: string
  /** When the student was marked former (ISO). Cleared when restored. */
  formerAt?: string
  /** Optional profile image URL (local `/student-avatars/...` or remote). */
  avatarUrl?: string
  /** Optional cover/banner image URL (local `/student-covers/...`). */
  coverPhotoUrl?: string
  note?: string
  /**
   * How homework usually works for this student.
   * Missing means optional. Do not write that default onto existing students.
   */
  homeworkPolicy?: HomeworkPolicy
  /**
   * The teacher's pick of series and grade for this student's one main Learning Program.
   * Missing means it is read from the assigned books. Do not write a default.
   */
  learningProgram?: StudentLearningProgram
  /** Current English level (CEFR step plus an optional note). Missing means not set. */
  englishLevel?: StudentEnglishLevel
  /** Teacher-written statements about this learner. Missing means none. */
  learningObservations?: StudentObservation[]
  /** What needs attention now. Active, then resolved or removed. Missing means none. */
  focusAreas?: StudentFocusArea[]
  className?: string
  /**
   * IANA timezone for class times (secondary clock + weekly slot anchor).
   * Missing → treated as Asia/Shanghai.
   */
  timeZone?: string
  /** Default Timed Challenge difficulty; used when launching play from profile / plan. */
  defaultDifficultyTier?: DifficultyTier
  /** Ordered quiz IDs the teacher assigned; empty = no path yet (new students). */
  assignedQuizIds?: string[]
  /** Optional map node positions keyed by quiz id (x/y percentages). */
  mapNodeLayout?: Record<string, { xPct: number; yPct: number }>
  /** Optional teacher-edited walking routes keyed by `fromQuizId`. */
  mapPathSegments?: Record<string, { points: Array<{ xPct: number; yCanvasPct: number }> }>
  /**
   * Optional entry position before the first quest (canvas %). Legacy single point;
   * prefer `mapPathStartSegment` for multi-point routes.
   */
  mapPathStartPoint?: { xPct: number; yCanvasPct: number }
  /**
   * Optional polyline from entry to quest 1 (teacher-only). Last point is kept in sync with the first node.
   */
  mapPathStartSegment?: { points: Array<{ xPct: number; yCanvasPct: number }> }
  /** Teacher-assigned curriculum books for local reader flow. */
  assignedBookIds?: string[]
  /**
   * Which assigned books are on the class desk.
   * Missing ids are in class. Paused and finished stay on the shelf with their place.
   */
  bookAssignmentStatus?: Record<string, StudentBookAssignmentStatus>
  /** Teacher-assigned curriculum units (book+unit reference). */
  assignedUnitRefs?: Array<{ bookId: string; unitId: string }>
  /**
   * Optional `StudentSectionOption.id` from the book outline — where reading should start
   * when there is no earlier completed class with a chosen section.
   * @deprecated Prefer `curriculumBookStarts` (one start per book). Kept for migration / Classes fallback.
   */
  curriculumAnchorSectionId?: string
  /**
   * Per assigned book: teacher-set starting place (lesson piece + mapped page).
   * Last-class bookmark / reader history still win when opening after real progress.
   */
  curriculumBookStarts?: Record<
    string,
    {
      sectionId: string
      unitId: string
      /** Printed / mapped book page (not raw PDF index). */
      mappedPage: number
      updatedAt: string
    }
  >
  /**
   * Where this student is in each assigned book (PDF page). The single source for where
   * the next class opens; moved by page turns in class and by setting a starting place.
   */
  bookPlaces?: Record<
    string,
    {
      unitId: string
      pdfPage: number
      updatedAt: string
    }
  >
  /** Book whose place moved most recently in class (drives which book is up next). */
  lastTaughtBookId?: string
  /** Per-session reading history entries captured from the Books reader when opened from a student context. */
  curriculumHistory?: Array<{
    id: string
    bookId: string
    unitId: string
    page: number
    openedAt: string
    closedAt?: string
  }>
  /** Scheduled class sessions for this student (teacher planning flow). */
  scheduledClasses?: StudentClassSession[]
  /**
   * Plan rows from a reviewed class that had no later planned session yet.
   * The next created session receives each row once.
   */
  pendingPlanCarryOver?: ClassPlanItem[]
  /**
   * Whether outstanding homework is still brought into a later class.
   * A missing id is still awaiting review. `postponed` waits for a later class.
   * `dismissed` was removed or skipped permanently and is not inserted again.
   * This is not the student result and does not mark the assignment reviewed.
   */
  homeworkReviewQueue?: Record<string, HomeworkReviewQueueState>
  /** Teacher-managed practice word list (thin word review; not full Phase 4 bank). */
  wordReviewEntries?: StudentWordReviewEntry[]
  /** Lowercase word keys hidden from review lists and prep signals. */
  wordReviewHidden?: string[]
  /** Per-lesson page range overrides keyed by `bookId::unitId::lessonId`. */
  lessonRangeOverrides?: Record<string, { startPage: number; endPage: number; updatedAt: string }>
  /**
   * When true, the lesson welcome screen says "Welcome" (not "Welcome back") until the first class ends.
   * Set when adding a brand-new student who has never had a class with you.
   */
  firstClassWelcome?: boolean
  /**
   * How this student pays. Missing means private, RMB, a 24-hour notice, and no rate yet.
   * A school name in `billingGroup` means parent invoices do not include them.
   */
  paymentAgreement?: StudentPaymentAgreement
  /**
   * One open parent-invoice draft. No rate, number, or covered classes are frozen here.
   * Amounts are computed live from the current agreement rate.
   */
  paymentDraft?: StudentPaymentDraft
  /**
   * Frozen parent invoices for this student (sent, paid, or void).
   * Newest last. Numbers are global across students and never reused.
   */
  paymentInvoices?: StudentPaymentInvoice[]
}

/**
 * Billing agreement stored on the student. No invoice is created from this.
 * `billingGroup` is `private` or a school name.
 * `rateUsdCents` is the USD price per class, in whole cents.
 * `payCurrency` is what they pay in (default RMB) and does not change the USD price.
 * `noticeHours` is the free-cancel window (default 24). 0 = anytime before class starts.
 * `paidThroughMonth` is YYYY-MM: completed classes in that month and earlier are settled.
 * `settledMonths` are extra YYYY-MM values marked settled without moving paid through.
 */
export interface StudentPaymentAgreement {
  billingGroup: string
  rateUsdCents?: number
  payCurrency: string
  noticeHours: number
  /** YYYY-MM in the student’s timezone. */
  paidThroughMonth?: string
  /** Extra YYYY-MM values strictly after paid through. */
  settledMonths?: string[]
}

/** Catch-up = completed unbilled only. Month = one calendar month still on the schedule. */
export type StudentPaymentDraftKind = 'catch_up' | 'month'

/**
 * Editable invoice draft. Presence means draft. No USD snapshot — rate is read live.
 * Waiving a class does not settle it; send (Phase 4) freezes coverage.
 */
export interface StudentPaymentDraft {
  kind: StudentPaymentDraftKind
  /** YYYY-MM when kind is month. Omitted for catch-up. */
  monthKey?: string
  /** Class ids taken off before send. Sticky even if the class leaves and returns. */
  waivedClassIds: string[]
  updatedAt: string
}

export type StudentPaymentInvoiceStatus = 'sent' | 'paid' | 'void'

/** One amount line frozen at send. Full-price classes group; gifts and custom prices are their own lines. */
export interface StudentPaymentInvoiceLine {
  monthKey: string
  durationMinutes: number
  classCount: number
  /** Whole USD cents for this line. */
  amountUsdCents: number
  /** USD cents charged per class on this line (0 for a gift). */
  rateUsdCents: number
  /** Class dates for this line, e.g. "Dec 2 · 6:00 PM". */
  dateLabels: string[]
  /** Optional line title, e.g. "Gift". When omitted, the month label is used. */
  title?: string
}

/**
 * Frozen parent invoice. Never edits in place for money fields.
 * Void keeps the number and may release covered class ids.
 */
export interface StudentPaymentInvoice {
  /** Global sequence number without the #, e.g. "001". */
  number: string
  status: StudentPaymentInvoiceStatus
  kind: StudentPaymentDraftKind
  /** YYYY-MM when kind is month. Null / omitted for catch-up. */
  monthKey?: string | null
  /** Snapshot of the student name at send. */
  studentName: string
  /** Teacher name frozen at send. */
  teacherName: string
  /** Teacher email frozen at send. */
  teacherEmail: string
  /** Pay currency at send (usually RMB). */
  payCurrency: string
  /** USD cents per class frozen at send. */
  rateUsdCents: number
  /** Whole USD cents total. */
  totalUsdCents: number
  /** Whole RMB fen (or minor units of payCurrency). */
  totalPayMinor: number
  /**
   * USD → pay currency rate used at send (6 decimal places).
   * For RMB this is USD→CNY. Printed: rate × USD total = pay total.
   */
  fxRate: number
  /** Calendar date of the rate, YYYY-MM-DD (UTC from the FX source). */
  fxRateDate: string
  /** ISO time when marked sent. */
  sentAt: string
  /** Class ids this invoice covers (charged at send, not waived). */
  coveredClassIds: string[]
  lines: StudentPaymentInvoiceLine[]
  /** Relative paths under /api/local-data/payment-assets for frozen copies. */
  signatureAssetPath?: string
  alipayQrAssetPath?: string
  /** ISO date when marked paid. */
  paidAt?: string
  /** Amount received in pay-currency minor units (fen for RMB). */
  amountReceivedMinor?: number
  /** ISO time when voided. */
  voidedAt?: string
}

export type StudentWordReviewStrength = 'needs_practice' | 'strong'

export type StudentWordReviewSource = 'manual' | 'seeded'

export interface StudentWordReviewEntry {
  word: string
  strength: StudentWordReviewStrength
  source: StudentWordReviewSource
  updatedAt: string
}

/** Distinct students from saved results, for pickers (same source as Student Results page). */
export interface KnownStudentSummary {
  name: string
  lastDate: string
  totalQuizzes: number
}

export type AnimationPresetId = string

export interface AnimationSettings {
  success: AnimationPresetId
  perfect: AnimationPresetId
  fail: AnimationPresetId
}

export interface ChallengeDefinition {
  id: string
  order: number
  title: string
  description: string
  quizId: string
  coinReward: number
  passThreshold: number
  isActive: boolean
}

export type ChallengeProgressStatus = 'locked' | 'unlocked' | 'completed'

export interface StudentChallengeProgress {
  challengeId: string
  status: ChallengeProgressStatus
  bestScorePct: number
  attemptCount: number
  completedAt?: string
}

export interface CoinTransaction {
  id: string
  studentKey: string
  challengeId: string
  amount: number
  reason: 'challenge_completion'
  createdAt: string
}

export interface StudentProgressRecord {
  studentKey: string
  currentChallengeOrder: number
  totalCoins: number
  challenges: StudentChallengeProgress[]
  coinTransactions: CoinTransaction[]
  updatedAt: string
  version: number
}
