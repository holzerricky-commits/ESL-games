import { describe, expect, it } from 'vitest'
import {
  filterStudentsByRosterStatus,
  sortStudentsForRoster,
} from '@/lib/students/students-roster-view'
import type { StudentListItemView } from '@/lib/students/types'

function stub(partial: Partial<StudentListItemView> & Pick<StudentListItemView, 'id' | 'name'>): StudentListItemView {
  return {
    studentKey: partial.name.toLowerCase(),
    avatarUrl: undefined,
    coverPhotoUrl: undefined,
    levelLabel: 'Level 1',
    timeZone: 'Asia/Shanghai',
    progressLabel: '0% progress',
    coinsLabel: 'Coins: 0',
    currentChallengeLabel: 'No challenges assigned yet',
    totalAttempts: 0,
    lastActiveLabel: 'No activity yet',
    nextClassLabel: 'No upcoming class',
    nextClassAt: null,
    nextClassId: null,
    curriculumBookLabel: '—',
    curriculumUnitLabel: '—',
    curriculumPageLabel: '—',
    curriculumThumbFilePath: null,
    curriculumThumbUnitId: null,
    curriculumThumbPage: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    needsSetup: false,
    setupHint: '',
    finishSetupHref: `/students/${partial.id}?setup=1`,
    openPlanHref: `/students/${partial.id}?tab=classes`,
    isOnBreak: false,
    isFormer: false,
    paymentMarker: null,
    ...partial,
  }
}

describe('students-roster-view', () => {
  const alex = stub({
    id: 'a',
    name: 'Alex',
    nextClassAt: '2026-07-28T10:00:00.000Z',
    needsSetup: false,
  })
  const mei = stub({
    id: 'm',
    name: 'Mei',
    nextClassAt: '2026-07-27T10:00:00.000Z',
    needsSetup: true,
  })
  const zoe = stub({
    id: 'z',
    name: 'Zoe',
    nextClassAt: null,
    needsSetup: false,
    isOnBreak: true,
  })
  const lin = stub({
    id: 'l',
    name: 'Lin',
    nextClassAt: null,
    needsSetup: false,
    isFormer: true,
  })

  it('filters by status', () => {
    const all = [alex, mei, zoe, lin]
    expect(filterStudentsByRosterStatus(all, 'active').map((s) => s.id)).toEqual(['a', 'm'])
    expect(filterStudentsByRosterStatus(all, 'needsSetup').map((s) => s.id)).toEqual(['m'])
    expect(filterStudentsByRosterStatus(all, 'onBreak').map((s) => s.id)).toEqual(['z'])
    expect(filterStudentsByRosterStatus(all, 'former').map((s) => s.id)).toEqual(['l'])
  })

  it('sorts by name, next class, and needs setup', () => {
    const active = [alex, mei]
    expect(sortStudentsForRoster(active, 'name').map((s) => s.id)).toEqual(['a', 'm'])
    expect(sortStudentsForRoster(active, 'nextClass').map((s) => s.id)).toEqual(['m', 'a'])
    expect(sortStudentsForRoster(active, 'needsSetup').map((s) => s.id)).toEqual(['m', 'a'])
  })

  it('puts students without a next class after those with one', () => {
    const none = stub({ id: 'n', name: 'Nora', nextClassAt: null })
    expect(sortStudentsForRoster([alex, none], 'nextClass').map((s) => s.id)).toEqual(['a', 'n'])
  })
})
