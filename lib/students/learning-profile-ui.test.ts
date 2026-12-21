// @vitest-environment jsdom
import { createElement, act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const toastError = vi.fn()
const toastSuccess = vi.fn()
vi.mock('sonner', () => ({ toast: { error: (m: string) => toastError(m), success: (m: string) => toastSuccess(m) } }))
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    createElement('a', { href, ...rest }, children as never),
}))

import { StudentHomeProfileSection } from '@/components/students/student-home-profile-section'
import type { BookLibraryPayload, BookRecord } from '@/lib/books/types'
import { LEARNING_PROFILE_LIMITS, readLearningProfile } from '@/lib/students/learning-profile'
import type { StudentProfileView } from '@/lib/students/types'
import { getStudents, saveStudents } from '@/lib/storage'
import type { StudentRecord } from '@/lib/types'

let root: Root | null = null
let host: HTMLDivElement | null = null

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

beforeEach(() => {
  localStorage.clear()
  toastError.mockClear()
  toastSuccess.mockClear()
})

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
})

function book(partial: Partial<BookRecord> & Pick<BookRecord, 'id' | 'title'>): BookRecord {
  return {
    units: [{ id: `${partial.id}-u1`, title: 'U1', filePath: `book-library/${partial.id}/book.pdf` }],
    ...partial,
  } as BookRecord
}

const LIBRARY: BookLibraryPayload = {
  books: [
    book({ id: 'j3-stu', title: 'Journeys 3 Student book', series: 'Journeys', grade: 'G3', role: 'Student book' }),
    book({ id: 'j3-lit', title: 'Journeys 3 Literature', series: 'Journeys', grade: 'G3', role: 'Literature' }),
    book({ id: 'w3', title: 'Wonders 3', series: 'Wonders', grade: 'G3', role: 'Student book' }),
  ],
}

function seed(overrides: Partial<StudentRecord> = {}) {
  const iso = '2026-04-20T10:00:00.000Z'
  saveStudents([{ id: 's1', name: 'Lina', createdAt: iso, updatedAt: iso, ...overrides }])
}

function stored(): StudentRecord {
  return getStudents().find((row) => row.id === 's1')!
}

function mount(props: { bookLibrary?: BookLibraryPayload | null; libraryLoading?: boolean } = {}) {
  const element: ReactElement = createElement(StudentHomeProfileSection, {
    student: { id: 's1' } as unknown as StudentProfileView,
    studentId: 's1',
    bookLibrary: props.bookLibrary ?? null,
    libraryLoading: props.libraryLoading ?? false,
  })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root?.render(element))
  return host
}

function section(el: HTMLElement, label: string): HTMLElement {
  const found = el.querySelector(`section[aria-label="${label}"]`)
  if (!found) throw new Error(`No section ${label}`)
  return found as HTMLElement
}

function button(within: HTMLElement, text: string): HTMLButtonElement {
  const found = Array.from(within.querySelectorAll('button')).find((b) => b.textContent?.trim() === text)
  if (!found) throw new Error(`No button "${text}" in: ${within.textContent}`)
  return found as HTMLButtonElement
}

function click(node: Element) {
  act(() => {
    node.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}

function type(input: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
}

function key(input: Element, name: string) {
  act(() => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
  })
}

function field(within: HTMLElement, label: string): HTMLInputElement {
  const found = within.querySelector(`input[aria-label="${label}"]`)
  if (!found) throw new Error(`No field ${label}`)
  return found as HTMLInputElement
}

describe('profile empty states', () => {
  it('says plainly that nothing is set, without inventing content', () => {
    seed()
    const el = mount()
    expect(section(el, 'English level').textContent).toContain('Not set.')
    expect(section(el, 'Focus areas').textContent).toContain('Nothing needs special attention right now.')
    expect(section(el, 'Observations').textContent).toContain('None yet.')
    expect(section(el, 'Learning Program').textContent).toContain('No program yet.')
    expect(el.querySelectorAll('[role="radio"][aria-checked="true"]')).toHaveLength(0)
  })

  it('shows a loading note while the library loads', () => {
    seed({ assignedBookIds: ['j3-stu'] })
    const el = mount({ libraryLoading: true })
    expect(section(el, 'Learning Program').textContent).toContain('Loading books…')
  })

  it('does not write anything just by being opened', () => {
    seed()
    const before = JSON.stringify(getStudents())
    mount({ bookLibrary: LIBRARY })
    expect(JSON.stringify(getStudents())).toBe(before)
  })
})

describe('English level', () => {
  it('saves the chosen level and shows it as selected', () => {
    seed()
    const el = mount()
    const radios = Array.from(el.querySelectorAll('[role="radio"]'))
    expect(radios.map((r) => r.textContent)).toEqual(['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1'])

    click(radios[2]!)

    expect(stored().englishLevel?.level).toBe('a2')
    const checked = el.querySelectorAll('[role="radio"][aria-checked="true"]')
    expect(checked).toHaveLength(1)
    expect(checked[0]?.textContent).toBe('A2')
  })

  it('saves a note, keeps it when the level changes, and clears everything', () => {
    seed()
    const el = mount()
    const card = () => section(el, 'English level')
    click(card().querySelectorAll('[role="radio"]')[1]!)

    type(field(card(), 'Level note'), 'Reads at A2, speaks at A1')
    click(button(card(), 'Save note'))
    expect(stored().englishLevel).toMatchObject({ level: 'a1', note: 'Reads at A2, speaks at A1' })

    click(card().querySelectorAll('[role="radio"]')[2]!)
    expect(stored().englishLevel).toMatchObject({ level: 'a2', note: 'Reads at A2, speaks at A1' })

    click(button(card(), 'Clear'))
    expect(stored()).not.toHaveProperty('englishLevel')
    expect(card().textContent).toContain('Not set.')
  })
})

describe('Focus areas', () => {
  it('adds one, counts it, and keeps it visible after saving', () => {
    seed()
    const el = mount()
    const card = () => section(el, 'Focus areas')

    const input = field(card(), 'New focus area')
    expect(button(card(), 'Add').disabled).toBe(true)
    type(input, 'Answer in complete sentences')
    expect(button(card(), 'Add').disabled).toBe(false)
    click(button(card(), 'Add'))

    expect(readLearningProfile(stored()).focusAreas.map((row) => row.text)).toEqual(['Answer in complete sentences'])
    expect(card().textContent).toContain('Answer in complete sentences')
    expect(card().textContent).toContain(`1 of ${LEARNING_PROFILE_LIMITS.activeFocusMax} active`)
    expect(field(card(), 'New focus area').value).toBe('')
  })

  it('adds with Enter and refuses a duplicate with the reason, keeping what was typed', () => {
    seed()
    const el = mount()
    const card = () => section(el, 'Focus areas')
    type(field(card(), 'New focus area'), 'Past tense')
    key(field(card(), 'New focus area'), 'Enter')
    expect(readLearningProfile(stored()).focusAreas).toHaveLength(1)

    type(field(card(), 'New focus area'), 'past tense')
    click(button(card(), 'Add'))
    expect(toastError).toHaveBeenCalledWith('That is already on the list.')
    expect(readLearningProfile(stored()).focusAreas).toHaveLength(1)
    expect(field(card(), 'New focus area').value).toBe('past tense')
  })

  it('resolves into a history list, reopens, and stops adding at the limit', () => {
    seed()
    const el = mount()
    const card = () => section(el, 'Focus areas')
    for (let i = 0; i < LEARNING_PROFILE_LIMITS.activeFocusMax; i += 1) {
      type(field(card(), 'New focus area'), `Focus ${i}`)
      click(button(card(), 'Add'))
    }
    expect(field(card(), 'New focus area').disabled).toBe(true)
    expect(button(card(), 'Add').disabled).toBe(true)
    expect(card().textContent).toContain('Resolve or remove one to add another.')

    const firstRow = card().querySelector('ul[aria-label="Active focus areas"] li')!
    click(button(firstRow as HTMLElement, 'Resolved'))
    expect(readLearningProfile(stored()).focusAreas.find((row) => row.text === 'Focus 0')?.status).toBe('resolved')
    expect(card().textContent).toContain('Resolved (1)')
    expect(field(card(), 'New focus area').disabled).toBe(false)

    const resolvedRow = card().querySelector('ul[aria-label="Resolved focus areas"] li')!
    click(button(resolvedRow as HTMLElement, 'Reopen'))
    expect(readLearningProfile(stored()).focusAreas.every((row) => row.status === 'active')).toBe(true)
    expect(card().textContent).not.toContain('Resolved (')
  })

  it('asks before removing, and Keep leaves it alone', () => {
    seed()
    const el = mount()
    const card = () => section(el, 'Focus areas')
    type(field(card(), 'New focus area'), 'Past tense')
    click(button(card(), 'Add'))
    const row = () => card().querySelector('ul[aria-label="Active focus areas"] li') as HTMLElement

    click(button(row(), 'Remove'))
    expect(row().textContent).toContain('Remove this focus area?')
    click(button(row(), 'Keep'))
    expect(readLearningProfile(stored()).focusAreas).toHaveLength(1)

    click(button(row(), 'Remove'))
    click(button(row(), 'Remove'))
    expect(stored()).not.toHaveProperty('focusAreas')
    expect(card().textContent).toContain('Nothing needs special attention right now.')
  })
})

describe('Observations', () => {
  it('adds, edits with Save, cancels an edit with Escape', () => {
    seed()
    const el = mount()
    const card = () => section(el, 'Observations')
    type(field(card(), 'New observation'), 'Needs repetition to retain new words')
    click(button(card(), 'Add'))
    const row = () => card().querySelector('ul[aria-label="Observations"] li') as HTMLElement
    expect(row().textContent).toContain('Needs repetition to retain new words')

    click(button(row(), 'Edit'))
    type(field(row(), 'Edit observation'), 'Needs repetition to keep new words')
    key(field(row(), 'Edit observation'), 'Escape')
    expect(readLearningProfile(stored()).observations[0]?.text).toBe('Needs repetition to retain new words')

    click(button(row(), 'Edit'))
    type(field(row(), 'Edit observation'), 'Needs repetition to keep new words')
    click(button(row(), 'Save'))
    expect(readLearningProfile(stored()).observations[0]?.text).toBe('Needs repetition to keep new words')
    expect(row().textContent).toContain('Needs repetition to keep new words')
  })

  it('keeps the editor open and says why when an edit is refused', () => {
    seed()
    const el = mount()
    const card = () => section(el, 'Observations')
    type(field(card(), 'New observation'), 'First')
    click(button(card(), 'Add'))
    const row = () => card().querySelector('ul[aria-label="Observations"] li') as HTMLElement
    click(button(row(), 'Edit'))
    type(field(row(), 'Edit observation'), '   ')
    click(button(row(), 'Save'))
    expect(toastError).toHaveBeenCalledWith('Write something first.')
    expect(field(row(), 'Edit observation')).toBeTruthy()
    expect(readLearningProfile(stored()).observations[0]?.text).toBe('First')
  })

  it('shows what already exists when the section opens', () => {
    seed({
      learningObservations: [
        { id: 'o1', text: 'Understands stories, short answers', createdAt: '2026-04-20T10:00:00.000Z', updatedAt: '2026-04-20T10:00:00.000Z' },
      ],
      focusAreas: [
        { id: 'f1', text: 'Complete sentences', status: 'active', createdAt: '2026-04-20T10:00:00.000Z', updatedAt: '2026-04-20T10:00:00.000Z' },
      ],
      englishLevel: { level: 'b1', note: 'Solid reader', updatedAt: '2026-04-20T10:00:00.000Z' },
    })
    const el = mount()
    expect(section(el, 'Observations').textContent).toContain('Understands stories, short answers')
    expect(section(el, 'Focus areas').textContent).toContain('Complete sentences')
    expect(el.querySelector('[role="radio"][aria-checked="true"]')?.textContent).toBe('B1')
    expect(field(section(el, 'English level'), 'Level note').value).toBe('Solid reader')
  })
})

describe('Learning Program', () => {
  it('reads the program from the assigned books and lists what is and is not assigned', () => {
    seed({ assignedBookIds: ['j3-stu'] })
    const el = mount({ bookLibrary: LIBRARY })
    const card = section(el, 'Learning Program')
    expect(card.textContent).toContain('Journeys · Grade 3')
    expect(card.textContent).toContain('From the books assigned to this student')
    const rows = Array.from(card.querySelectorAll('ul[aria-label="Program materials"] li')).map((li) => li.textContent)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toContain('Journeys 3 Student book')
    expect(rows[0]).toContain('Assigned')
    expect(rows[1]).toContain('Journeys 3 Literature')
    expect(rows[1]).toContain('Not assigned')
    expect(card.querySelector('a')?.getAttribute('href')).toBe('/students/s1?tab=curriculum')
  })

  it('saves a chosen program, shows it as chosen, and can go back to the assigned books', () => {
    seed({ assignedBookIds: ['j3-stu'] })
    const el = mount({ bookLibrary: LIBRARY })
    const card = () => section(el, 'Learning Program')

    click(button(card(), 'Change'))
    const select = card().querySelector('select') as HTMLSelectElement
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual([
      'Journeys · Grade 3 (2 books)',
      'Wonders · Grade 3 (1 book)',
    ])
    type(select, select.options[1]!.value)
    click(button(card(), 'Save'))

    expect(stored().learningProgram).toMatchObject({ series: 'Wonders', grade: 'G3' })
    expect(card().textContent).toContain('Wonders · Grade 3')
    expect(card().textContent).toContain('Chosen by you')
    expect(card().textContent).toContain('Also assigned, from another program: Journeys 3 Student book')

    click(button(card(), 'Change'))
    click(button(card(), 'Use assigned books'))
    expect(stored()).not.toHaveProperty('learningProgram')
    expect(card().textContent).toContain('Journeys · Grade 3')
    expect(card().textContent).toContain('From the books assigned to this student')
  })

  it('cancelling a change saves nothing', () => {
    seed({ assignedBookIds: ['j3-stu'] })
    const el = mount({ bookLibrary: LIBRARY })
    const card = () => section(el, 'Learning Program')
    const before = JSON.stringify(getStudents())
    click(button(card(), 'Change'))
    click(button(card(), 'Cancel'))
    expect(JSON.stringify(getStudents())).toBe(before)
    expect(card().querySelector('select')).toBeNull()
  })
})
