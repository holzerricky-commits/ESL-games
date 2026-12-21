import type {
  DifficultyTier,
  StudentBookAssignmentStatus,
  StudentClassSession,
  StudentClassStatus,
} from '@/lib/types'

export type StudentProfileTab =
  | 'challenges'
  | 'curriculum'
  | 'classes'
  | 'map'
  | 'avatar'
  | 'words'
  | 'info'

/** Sections on the teacher student home (`/students/[id]`). */
export type StudentHomeSection =
  | 'now'
  | 'classes'
  | 'curriculum'
  | 'profile'
  | 'words'
  | 'payments'
  | 'info'

/**
 * Resolved billing agreement for the Payments section.
 * Missing stored fields are already filled with the defaults (private, RMB, 24 hours, no rate).
 */
export interface StudentPaymentAgreementView {
  /** `private`, or the school name. */
  billingGroup: string
  isPrivate: boolean
  schoolName: string | null
  /** False when the student belongs to a named school. */
  onParentInvoices: boolean
  /** Whole USD cents per class. Null when the teacher has not set a rate. */
  rateUsdCents: number | null
  /** Two-decimal dollar label, or empty when no rate is set. */
  rateUsdLabel: string
  /**
   * Usual class length for the rate field, from the weekly time or calendar.
   * Null when there is no length yet, or when this student has more than one length.
   */
  classLengthMinutes: number | null
  /** Where the length came from. Weekly times own it; calendar is a fallback. */
  classLengthSource: 'weekly' | 'calendar' | 'mixed' | 'none'
  /** Weekly times as readable lines, e.g. "Wed 6:00 PM · 25 min · every week". */
  regularClassLines: string[]
  /** Rate field label, e.g. "USD per 25-min class". */
  rateFieldLabel: string
  /** Short help under the rate field. */
  rateFieldHint: string
  payCurrency: string
  noticeHours: number
  /**
   * YYYY-MM. Completed classes in this month and earlier are settled.
   * Null when the teacher has not set a paid-through month yet.
   */
  paidThroughMonth: string | null
  /**
   * Extra YYYY-MM values marked settled on their own (strictly after paid through).
   * Sorted ascending. Empty when none.
   */
  settledMonths: string[]
}

/** Stored draft fields as shown on Payments. Null when none, or when the student is off parent invoices. */
export interface StudentPaymentDraftView {
  kind: 'catch_up' | 'month'
  /** YYYY-MM for a month draft; null for catch-up. */
  monthKey: string | null
  waivedClassIds: string[]
  updatedAt: string
}

/** Frozen invoice as shown on Payments. */
export interface StudentPaymentInvoiceView {
  number: string
  /** Display like #001. */
  numberLabel: string
  status: 'sent' | 'paid' | 'void'
  kind: 'catch_up' | 'month'
  monthKey: string | null
  /** Period label, e.g. "December 2026" or "Nov–Dec 2026". */
  title: string
  studentName: string
  teacherName: string
  teacherEmail: string
  payCurrency: string
  rateUsdCents: number
  rateUsdLabel: string
  totalUsdCents: number
  totalUsdLabel: string
  totalPayMinor: number
  /** Two-decimal pay amount, e.g. "122.50". */
  totalPayLabel: string
  fxRate: number
  fxRateDate: string
  sentAt: string
  coveredClassIds: string[]
  lines: Array<{
    monthKey: string
    monthLabel: string
    durationMinutes: number
    classCount: number
    amountUsdCents: number
    amountUsdLabel: string
    rateUsdCents: number
    dateLabels: string[]
    /** Optional line title, e.g. "Gift". */
    title: string | null
    /** e.g. "4 × 25 min · $17.50 = $70.00" or "Gift · $0.00" */
    label: string
  }>
  signatureAssetPath: string | null
  alipayQrAssetPath: string | null
  paidAt: string | null
  amountReceivedMinor: number | null
  amountReceivedLabel: string | null
  voidedAt: string | null
  /** One-line paste for WeChat. */
  pasteMessage: string
}

export interface StudentCurriculumUnitAssignmentView {
  bookId: string
  unitId: string
}

export interface StudentCurriculumHistoryEntryView {
  id: string
  bookId: string
  unitId: string
  page: number
  openedAt: string
  closedAt?: string
}

export interface StudentChallengeItemView {
  id: string
  /** Underlying Timed Challenge quiz id (for covers and linking). */
  quizId: string
  title: string
  description: string
  status: 'locked' | 'unlocked' | 'completed'
  bestScorePct: number
  attemptCount: number
  coinReward: number
}

export interface StudentListItemView {
  id: string
  studentKey: string
  name: string
  avatarUrl?: string
  /** Optional cover/banner photo shown on roster cards and the student page header. */
  coverPhotoUrl?: string
  levelLabel: string
  progressLabel: string
  coinsLabel: string
  currentChallengeLabel: string
  totalAttempts: number
  lastActiveLabel: string
  /** Human-readable nearest upcoming class label (or fallback if none). */
  nextClassLabel: string
  /** ISO time of next upcoming class for sorting; null when none. */
  nextClassAt: string | null
  /** Next upcoming class id, for opening PREPARE without starting the class. */
  nextClassId: string | null
  /** Resolved book title (or id) for list cards. */
  curriculumBookLabel: string
  curriculumUnitLabel: string
  curriculumPageLabel: string
  /** When all set, list card may show a PDF page thumbnail (requires book library). */
  curriculumThumbFilePath: string | null
  curriculumThumbUnitId: string | null
  curriculumThumbPage: number | null
  createdAt: string
  /** True until book, weekly schedule slot, and upcoming class are all set. */
  needsSetup: boolean
  /** Short hint for what is still missing (empty when setup is complete). */
  setupHint: string
  /** Plan link for students who still need setup (first missing step). */
  finishSetupHref: string
  /** Plan link when setup is complete. */
  openPlanHref: string
  /** On break — still on Students filter + schedule rail; history kept. */
  isOnBreak: boolean
  /** When put on break (ISO), if applicable. */
  onBreakAt?: string
  /** Former — only under the Former filter; history kept. */
  isFormer: boolean
  /** When marked former (ISO), if applicable. */
  formerAt?: string
  /** IANA timezone for class times (defaults to Asia/Shanghai when unset). */
  timeZone: string
  /**
   * Quiet roster chip for a private student with an open draft or a sent-unpaid invoice.
   * Null when settled, school, or nothing pending. Never an amount.
   */
  paymentMarker: 'draft' | 'unpaid' | null
}

export interface StudentCoinTransactionView {
  id: string
  amount: number
  createdAt: string
  reasonLabel: string
  challengeTitle?: string
  /** Running balance after this transaction (oldest → newest); matches banking-style ledgers. */
  balanceAfter: number
}

export interface StudentClassSessionView extends StudentClassSession {}

export interface StudentClassPrepSuggestionView {
  priorities: string[]
  activities: string[]
  wordsToRevisit: Array<{ word: string; reason: string }>
  summary: string
}

export interface StudentProfileView extends StudentListItemView {
  recentActivity: string[]
  practiceSummary: string
  challengeSummary: string
  completedChallengesLabel: string
  nextChallengeLabel: string
  totalCoins: number
  coinTransactions: StudentCoinTransactionView[]
  challengeItems: StudentChallengeItemView[]
  avatarSummary: string
  infoSummary: string
  /** Timed Challenge default difficulty (preselected on play setup). */
  defaultDifficultyTier: DifficultyTier
  assignedBookIds: string[]
  /** Missing ids are in class. */
  bookAssignmentStatus?: Record<string, StudentBookAssignmentStatus>
  assignedUnitRefs: StudentCurriculumUnitAssignmentView[]
  /** @deprecated Prefer `curriculumBookStarts`. */
  curriculumAnchorSectionId?: string
  /** Per-book teacher-set starting place (mapped page + lesson piece). */
  curriculumBookStarts?: Record<
    string,
    {
      sectionId: string
      unitId: string
      mappedPage: number
      updatedAt: string
    }
  >
  curriculumHistory: StudentCurriculumHistoryEntryView[]
  scheduledClasses: StudentClassSessionView[]
  /** True when the lesson screen should greet them as a first-time student (not "welcome back"). */
  showFirstClassWelcome: boolean
  /** IANA timezone for class times (defaults to Asia/Shanghai when unset on the record). */
  timeZone: string
  /** How this student pays. Defaults apply when the record has no agreement yet. */
  paymentAgreement: StudentPaymentAgreementView
  /**
   * Open invoice draft for a private student. Null when none is stored, or when the student is a school student.
   * Amounts are not stored here — build them with `buildPaymentDraftView`.
   */
  paymentDraft: StudentPaymentDraftView | null
  /** Frozen invoices newest first. Empty for school students. */
  paymentInvoices: StudentPaymentInvoiceView[]
}

export interface StudentClassSessionInputView {
  title: string
  scheduledFor: string
  durationMin: number
  status?: StudentClassStatus
  goals?: string[]
  activities?: string[]
  plannedVocabulary?: string[]
}
