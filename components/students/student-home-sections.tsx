'use client'

import Link from 'next/link'
import { StudentClassesTab } from '@/components/students/tabs/student-classes-tab'
import { StudentCurriculumTab } from '@/components/students/tabs/student-curriculum-tab'
import { StudentNowSection } from '@/components/students/tabs/student-now-section'
import { StudentWordsTab } from '@/components/students/tabs/student-words-tab'
import { StudentHomePaymentsSection } from '@/components/students/student-home-payments-section'
import { StudentHomeProfileSection } from '@/components/students/student-home-profile-section'
import { StudentHomeSettingsSection } from '@/components/students/student-home-settings-section'
import type { BookLibraryPayload } from '@/lib/books/types'
import type { StudentHomeSection, StudentProfileView } from '@/lib/students/types'
import { cn } from '@/lib/utils'

const HOME_SECTIONS: Array<{ value: StudentHomeSection; label: string }> = [
  { value: 'now', label: 'Now' },
  { value: 'classes', label: 'Classes' },
  { value: 'curriculum', label: 'Books' },
  { value: 'profile', label: 'Profile' },
  { value: 'words', label: 'Learning' },
  { value: 'payments', label: 'Payments' },
  { value: 'info', label: 'Settings' },
]

interface StudentHomeSectionsProps {
  student: StudentProfileView
  studentId: string
  activeSection: StudentHomeSection
  onDataUpdated: () => void
  bookLibrary?: BookLibraryPayload | null
  libraryLoading?: boolean
  showNav?: boolean
  showContent?: boolean
  navClassName?: string
}

export function StudentHomeSections({
  student,
  studentId,
  activeSection,
  onDataUpdated,
  bookLibrary = null,
  libraryLoading = false,
  showNav = true,
  showContent = true,
  navClassName,
}: StudentHomeSectionsProps) {
  const sectionHref = (value: StudentHomeSection) => `/students/${studentId}?tab=${value}`

  return (
    <div className={cn('flex flex-col', showNav && showContent ? 'gap-6' : showContent ? 'gap-0' : 'gap-0')}>
      {showNav ? (
        <nav
          aria-label="Student home sections"
          className={cn(
            'flex h-auto w-full flex-wrap justify-start gap-0 rounded-none border-b border-border bg-transparent p-0',
            navClassName,
          )}
        >
          {HOME_SECTIONS.map((section) => (
            <Link
              key={section.value}
              href={sectionHref(section.value)}
              aria-current={activeSection === section.value ? 'page' : undefined}
              className={cn(
                '-mb-px h-10 flex-none rounded-none border-x-0 border-t-0 border-b-2 border-transparent px-3 text-sm font-semibold text-muted-foreground transition-[color,border-color]',
                'hover:text-foreground',
                activeSection === section.value &&
                  'border-b-foreground bg-transparent text-foreground shadow-none',
              )}
            >
              {section.label}
            </Link>
          ))}
        </nav>
      ) : null}

      {showContent ? (
        <div className="pt-6">
          {activeSection === 'now' ? (
            <StudentNowSection
              student={student}
              studentId={studentId}
              bookLibrary={bookLibrary}
              onDataUpdated={onDataUpdated}
            />
          ) : null}
          {activeSection === 'classes' ? (
            <StudentClassesTab
              student={student}
              onUpdated={onDataUpdated}
              bookLibrary={bookLibrary}
              libraryLoading={libraryLoading}
            />
          ) : null}
          {activeSection === 'curriculum' ? (
            <StudentCurriculumTab
              student={student}
              onDataUpdated={onDataUpdated}
              bookLibrary={bookLibrary}
              libraryLoading={libraryLoading}
            />
          ) : null}
          {activeSection === 'profile' ? (
            <StudentHomeProfileSection
              student={student}
              studentId={studentId}
              bookLibrary={bookLibrary}
              libraryLoading={libraryLoading}
              onDataUpdated={onDataUpdated}
            />
          ) : null}
          {activeSection === 'words' ? (
            <StudentWordsTab student={student} studentId={studentId} onDataUpdated={onDataUpdated} />
          ) : null}
          {activeSection === 'payments' ? (
            <StudentHomePaymentsSection
              student={student}
              studentId={studentId}
              onDataUpdated={onDataUpdated}
            />
          ) : null}
          {activeSection === 'info' ? (
            <StudentHomeSettingsSection
              student={student}
              studentId={studentId}
              onDataUpdated={onDataUpdated}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
