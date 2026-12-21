import { describe, expect, it } from 'vitest'
import {
  resolveBookZoomShortcut,
  shouldResetZoomOnDoubleClick,
} from '@/lib/books/pinch-zoom-shortcuts'

const noMods = { altKey: false, ctrlKey: false, metaKey: false }

describe('resolveBookZoomShortcut', () => {
  it('maps 0 to fit', () => {
    expect(resolveBookZoomShortcut({ key: '0', ...noMods })).toBe('fit')
  })

  it('maps + and = to zoom in, - and _ to zoom out', () => {
    expect(resolveBookZoomShortcut({ key: '+', ...noMods })).toBe('in')
    expect(resolveBookZoomShortcut({ key: '=', ...noMods })).toBe('in')
    expect(resolveBookZoomShortcut({ key: '-', ...noMods })).toBe('out')
    expect(resolveBookZoomShortcut({ key: '_', ...noMods })).toBe('out')
  })

  it('leaves Ctrl/Cmd (browser zoom) and Alt (stamps) alone', () => {
    expect(resolveBookZoomShortcut({ key: '0', ...noMods, ctrlKey: true })).toBeNull()
    expect(resolveBookZoomShortcut({ key: '-', ...noMods, metaKey: true })).toBeNull()
    expect(resolveBookZoomShortcut({ key: '1', ...noMods, altKey: true })).toBeNull()
    expect(resolveBookZoomShortcut({ key: '0', ...noMods, altKey: true })).toBeNull()
  })

  it('ignores other keys', () => {
    expect(resolveBookZoomShortcut({ key: 'z', ...noMods })).toBeNull()
    expect(resolveBookZoomShortcut({ key: '1', ...noMods })).toBeNull()
  })
})

describe('shouldResetZoomOnDoubleClick', () => {
  const ok = {
    enabled: true,
    zoomActive: true,
    focusPhase: 'off' as const,
    inPageArea: true,
    onLessonBoard: false,
    onInteractiveElement: false,
  }

  it('resets when zoomed on the empty page in select mode', () => {
    expect(shouldResetZoomOnDoubleClick(ok)).toBe(true)
  })

  it('does nothing at fit', () => {
    expect(shouldResetZoomOnDoubleClick({ ...ok, zoomActive: false })).toBe(false)
  })

  it('does nothing in drawing modes', () => {
    expect(shouldResetZoomOnDoubleClick({ ...ok, enabled: false })).toBe(false)
  })

  it('does nothing during focus zoom', () => {
    expect(shouldResetZoomOnDoubleClick({ ...ok, focusPhase: 'draw' })).toBe(false)
    expect(shouldResetZoomOnDoubleClick({ ...ok, focusPhase: 'active' })).toBe(false)
  })

  it('does nothing outside the page, on the lesson board, or on controls/annotations', () => {
    expect(shouldResetZoomOnDoubleClick({ ...ok, inPageArea: false })).toBe(false)
    expect(shouldResetZoomOnDoubleClick({ ...ok, onLessonBoard: true })).toBe(false)
    expect(shouldResetZoomOnDoubleClick({ ...ok, onInteractiveElement: true })).toBe(false)
  })
})
