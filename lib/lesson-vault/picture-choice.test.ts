import { describe, expect, it } from 'vitest'
import { pictureChoiceMayReplace } from './picture-choice'

describe('pictureChoiceMayReplace', () => {
  it('allows the swap when the card still shows the picture that was clicked', () => {
    expect(pictureChoiceMayReplace('/api/local-data/lesson-vault/picture?v=1', '/api/local-data/lesson-vault/picture?v=1')).toBe(
      true,
    )
  })

  it('keeps a picture attached while the choice was downloading', () => {
    expect(
      pictureChoiceMayReplace(
        '/api/local-data/lesson-vault/picture?v=1',
        '/api/local-data/lesson-vault/picture?v=2',
      ),
    ).toBe(false)
    expect(pictureChoiceMayReplace('', null)).toBe(true)
  })
})