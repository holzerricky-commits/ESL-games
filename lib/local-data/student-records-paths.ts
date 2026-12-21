import { join } from 'node:path'

/** Local teacher data (not for serverless deploys). */
export const STUDENT_RECORDS_DIR = join(/* turbopackIgnore: true */ process.cwd(), 'data', 'students')

export const STUDENTS_JSON_PATH = join(STUDENT_RECORDS_DIR, 'students.json')

export const STUDENT_PROGRESS_JSON_PATH = join(STUDENT_RECORDS_DIR, 'student-progress.json')

export const BOOK_ANNOTATIONS_JSON_PATH = join(STUDENT_RECORDS_DIR, 'book-annotations.json')

export const WEEKLY_SCHEDULE_JSON_PATH = join(STUDENT_RECORDS_DIR, 'weekly-schedule.json')

export const CHALLENGE_DATA_JSON_PATH = join(STUDENT_RECORDS_DIR, 'challenge-data.json')

export const SAVED_WORDS_JSON_PATH = join(STUDENT_RECORDS_DIR, 'saved-words.json')

export const LESSON_VAULT_JSON_PATH = join(STUDENT_RECORDS_DIR, 'lesson-vault.json')

export const PRACTICE_SHEETS_JSON_PATH = join(STUDENT_RECORDS_DIR, 'practice-sheets.json')

export const LESSON_BOARD_LINKS_JSON_PATH = join(STUDENT_RECORDS_DIR, 'lesson-board-links.json')

export const READER_PROGRESS_JSON_PATH = join(STUDENT_RECORDS_DIR, 'reader-progress.json')

/** Teacher-confirmed lesson-part completion. Not last-read bookmarks or challenge-map progress. */
export const CONTENT_PROGRESS_JSON_PATH = join(STUDENT_RECORDS_DIR, 'content-progress.json')

/** Homework assignments. The session stores only the outcome, not the assignment text. */
export const HOMEWORK_JSON_PATH = join(STUDENT_RECORDS_DIR, 'homework.json')

export const ROSTER_PREFS_JSON_PATH = join(STUDENT_RECORDS_DIR, 'roster-prefs.json')

export const TEACHER_PAYMENT_PROFILE_JSON_PATH = join(
  STUDENT_RECORDS_DIR,
  'teacher-payment-profile.json',
)

export const INVOICE_SEQUENCE_JSON_PATH = join(STUDENT_RECORDS_DIR, 'invoice-sequence.json')

/** Live teacher signature + Alipay QR uploads. */
export const TEACHER_PAYMENT_ASSETS_DIR = join(STUDENT_RECORDS_DIR, 'payment-assets')

/** Frozen per-invoice copies of signature + QR (`001/`, `002/`, …). */
export const INVOICE_ASSETS_DIR = join(STUDENT_RECORDS_DIR, 'invoice-assets')
