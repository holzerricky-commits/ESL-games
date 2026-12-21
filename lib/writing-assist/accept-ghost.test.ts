import { describe, expect, it } from 'vitest'
import { planGhostAccept } from '@/lib/writing-assist/accept-ghost'
import { suggestNextWords } from '@/lib/writing-assist/ghost-complete'

const noSuggest = () => null

describe('planGhostAccept', () => {
  it('adds a trailing space at the end of the text', () => {
    const r = planGhostAccept('I want bett', 11, 11, 'er', noSuggest)
    expect(r.text).toBe('I want better ')
    expect(r.caret).toBe(r.text.length)
  })

  it('steps past an existing space instead of doubling it', () => {
    const r = planGhostAccept('I want bett to go', 11, 11, 'er', noSuggest)
    expect(r.text).toBe('I want better to go')
    expect(r.caret).toBe('I want better '.length)
  })

  it('inserts only the suffix before punctuation', () => {
    const r = planGhostAccept('I want bett.', 11, 11, 'er', noSuggest)
    expect(r.text).toBe('I want better.')
    expect(r.caret).toBe('I want better'.length)
  })

  it('inserts only the suffix before a newline or more word characters', () => {
    expect(planGhostAccept('bett\nnext', 4, 4, 'er', noSuggest).text).toBe('better\nnext')
    expect(planGhostAccept('bettx', 4, 4, 'er', noSuggest).caret).toBe(6)
  })

  it('runs the normal space pipeline (autocorrect applies to the finished word)', () => {
    const suggest = (w: string) => (w === 'recieve' ? { from: 'recieve', to: 'receive' } : null)
    const r = planGhostAccept('rec', 3, 3, 'ieve', suggest)
    expect(r.text).toBe('receive ')
  })
})

describe('next-word suggestions', () => {
  const none = new Map<string, string[]>()

  it('stays off by default (2-letter minimum kept)', () => {
    expect(suggestNextWords('you', '', none, new Set(), null, { text: 'you ', caret: 4 })).toEqual([])
  })

  it('predicts from the previous word right after a space when enabled', () => {
    const hits = suggestNextWords('you', '', none, new Set(), null, {
      text: 'you ',
      caret: 4,
      allowNextWord: true,
    })
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.length).toBeLessThanOrEqual(3)
    expect(hits[0]!.suffix).toBe(hits[0]!.word)
  })

  it('narrows by the first typed letter', () => {
    const hits = suggestNextWords('you', 'c', none, new Set(), null, {
      text: 'you c',
      caret: 5,
      allowNextWord: true,
    })
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every((h) => h.word.startsWith('c'))).toBe(true)
  })

  it('needs a previous word', () => {
    expect(
      suggestNextWords('', '', none, new Set(), null, { text: ' ', caret: 1, allowNextWord: true }),
    ).toEqual([])
  })
})
