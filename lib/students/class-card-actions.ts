/**
 * Which actions a class card offers. Derived from the existing lifecycle rules;
 * nothing here changes those rules. Callers own every handler and render
 * buttons from these ids.
 */

import { canMoveClassSessionStatus } from '@/lib/schedule/move-class-targets'
import {
  canOpenClassPrep,
  resolveClassEntryAction,
  resolveTodayClassTeachingState,
} from '@/lib/students/class-schedule-lifecycle'

type SessionLike = Parameters<typeof resolveClassEntryAction>[0]

export type DashboardRowActionId = 'reschedule' | 'mark_taught' | 'cancel' | 'delete' | 'move' | 'prepare' | 'enter'

/** Dashboard row actions, in display order. */
export function resolveDashboardRowActions(session: SessionLike, nowMs: number): DashboardRowActionId[] {
  const state = resolveTodayClassTeachingState(session, nowMs)
  const entry = resolveClassEntryAction(session, nowMs)
  const canMove = canMoveClassSessionStatus(session.status)

  if (state === 'missed' || entry === 'reschedule') {
    return ['reschedule', 'mark_taught', 'cancel', 'delete']
  }
  if (state === 'done' || state === 'cancelled' || entry === 'none') return []

  const actions: DashboardRowActionId[] = []
  if (canMove) actions.push('move')
  if (entry === 'enter' || entry === 'continue') {
    if (canOpenClassPrep(session)) actions.push('prepare')
    actions.push('enter')
    return actions
  }
  actions.push('prepare')
  return actions
}

export type UpcomingActionId = 'prepare' | 'enter' | 'reopen' | 'cancel'

/**
 * Upcoming lessons actions. "prepare" and "enter" are buttons on the card (Enter, then Prepare at the far
 * right); "cancel" and "reopen" live in the card's "..." menu. Preview is no longer an action.
 */
export function resolveUpcomingActions(session: SessionLike, nowMs: number): UpcomingActionId[] {
  const entry = resolveClassEntryAction(session, nowMs)
  const actions: UpcomingActionId[] = []
  if (canOpenClassPrep(session) || entry === 'prepare') actions.push('prepare')
  if (entry === 'enter' || entry === 'continue') actions.push('enter')
  if (session.status === 'cancelled') actions.push('reopen')
  else if (session.status !== 'in_progress') actions.push('cancel')
  return actions
}
