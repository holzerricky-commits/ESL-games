import { describe, expect, it } from 'vitest'
import {
  exampleSentencesForWords,
  findExampleSentenceForWord,
} from '@/lib/lesson-vault/page-example-sentence'

describe('findExampleSentenceForWord', () => {
  it('skips the headword label and uses the context sentence', () => {
    const text = [
      'afraid',
      'scared; frightened',
      'The little bird was afraid of the big dog.',
      'depend',
      'Friends depend on each other.',
    ].join('\n')
    expect(findExampleSentenceForWord(text, 'afraid')).toBe(
      'The little bird was afraid of the big dog.',
    )
    expect(findExampleSentenceForWord(text, 'depend')).toBe('Friends depend on each other.')
  })

  it('prefers the example statement over the What/How prompt', () => {
    const text = [
      'rescue',
      'What is another word for rescue?',
      'We watched the firefighter rescue the cat from the tree.',
      'secret',
      'What is special about secret?',
      'Mandy whispered a secret to me.',
    ].join('\n')
    expect(findExampleSentenceForWord(text, 'rescue')).toBe(
      'We watched the firefighter rescue the cat from the tree.',
    )
    expect(findExampleSentenceForWord(text, 'secret')).toBe('Mandy whispered a secret to me.')
  })

  it('matches common inflected forms on the page', () => {
    const text = ['depend', 'Nick depends on his dad to help him.', 'What do you depend on?'].join('\n')
    expect(findExampleSentenceForWord(text, 'depend')).toBe('Nick depends on his dad to help him.')
  })

  it('returns empty when the word only appears as a bare label', () => {
    expect(findExampleSentenceForWord('Vocabulary\nafraid\ndepend', 'afraid')).toBe('')
  })
})

describe('exampleSentencesForWords', () => {
  it('maps several headwords across pages', () => {
    const map = exampleSentencesForWords(
      ['The kitten peered into the box.', 'They will rescue the bird.'],
      ['peered', 'rescue', 'missing'],
    )
    expect(map.peered).toBe('The kitten peered into the box.')
    expect(map.rescue).toBe('They will rescue the bird.')
    expect(map.missing).toBeUndefined()
  })
})
