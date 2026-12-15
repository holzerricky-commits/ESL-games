import { describe, expect, it } from 'vitest'
import {
  arasaacChoice,
  arasaacChoices,
  clearPastelkiCatalogCache,
  clipartFreeChoice,
  clipartFreeChoices,
  fluentChoice,
  fluentChoices,
  isAllowedPictureUrl,
  mergePictureChoices,
  parseClipartFreeResults,
  pastelkiChoice,
  pastelkiChoices,
  pixabayChoice,
  rankPastelkiItems,
  relevantFluentNames,
  titleHasKeywordWord,
  type PastelkiCatalogItem,
} from './picture-sources'

const c = (n: string) => ({ thumb: `t-${n}`, full: `f-${n}` })

const pk = (partial: Partial<PastelkiCatalogItem> & Pick<PastelkiCatalogItem, 'slug' | 'titleEn'>): PastelkiCatalogItem => ({
  category: partial.category ?? 'zwierzeta',
  pngUrl: partial.pngUrl ?? `https://pastelki.club/files/${partial.slug}/${partial.slug}-v1.png`,
  svgUrl: partial.svgUrl ?? `https://pastelki.club/files/${partial.slug}/${partial.slug}-v1.svg`,
  ...partial,
})

describe('vault picture sources', () => {
  it('only downloads from known picture hosts over https', () => {
    expect(isAllowedPictureUrl('https://static.arasaac.org/pictograms/1/1_500.png')).toBe(true)
    expect(isAllowedPictureUrl('https://cdn.pixabay.com/photo/x.jpg')).toBe(true)
    expect(isAllowedPictureUrl('https://api.iconify.design/fluent-emoji-flat/x.svg')).toBe(true)
    expect(isAllowedPictureUrl('https://pastelki.club/files/cat/cat-v4.png')).toBe(true)
    expect(
      isAllowedPictureUrl('https://cdn.jsdelivr.net/gh/tobob/pastelki-assets@main/svg/zwierzeta/cat.svg'),
    ).toBe(true)
    expect(isAllowedPictureUrl('https://cdn.jsdelivr.net/gh/other/repo@main/x.svg')).toBe(false)
    expect(isAllowedPictureUrl('https://clipart.free/media/cat.png')).toBe(true)
    expect(isAllowedPictureUrl('http://static.arasaac.org/x.png')).toBe(false)
    expect(isAllowedPictureUrl('https://evil.example/arasaac.org.png')).toBe(false)
    expect(isAllowedPictureUrl('file:///etc/passwd')).toBe(false)
  })

  it('ARASAAC: exact matches first, fuzzy search only when allowed', async () => {
    const asked: string[] = []
    const fetchJson = async (url: string) => {
      asked.push(url)
      if (url.includes('/bestsearch/')) return null
      return [{ _id: 7 }, { _id: 8, violence: true }, { _id: 9 }]
    }
    expect(await arasaacChoices('Riverbank', fetchJson, { limit: 3, fuzzy: false })).toEqual([])
    expect(await arasaacChoices('riverbank', fetchJson, { limit: 3, fuzzy: true })).toEqual([
      arasaacChoice(7),
      arasaacChoice(9),
    ])
    expect(asked[0]).toBe('https://api.arasaac.org/v1/pictograms/en/bestsearch/riverbank')
  })

  it('Fluent emoji: keeps names with the keyword as a word, drops skin tones and loose matches', async () => {
    const icons = [
      'fluent-emoji-flat:man-running-light',
      'fluent-emoji-flat:person-running',
      'fluent-emoji-flat:running-shoe',
      'fluent-emoji-flat:runway',
    ]
    expect(relevantFluentNames('run', icons)).toEqual(['person-running', 'running-shoe'])
    expect(relevantFluentNames('car', ['fluent-emoji-flat:card-index', 'fluent-emoji-flat:racing-car'])).toEqual([
      'racing-car',
    ])
    const fetchJson = async () => ({ icons: ['fluent-emoji-flat:world-map'] })
    expect(await fluentChoices('world', fetchJson, 2)).toEqual([fluentChoice('world-map')])
  })

  it('uses the lasting Pixabay CDN copy instead of the expiring API link', () => {
    expect(
      pixabayChoice(
        'https://cdn.pixabay.com/photo/2014/04/06/03/12/starfish-317511_150.jpg',
        'https://pixabay.com/get/x_1280.jpg',
      ),
    ).toEqual({
      thumb: 'https://cdn.pixabay.com/photo/2014/04/06/03/12/starfish-317511_150.jpg',
      full: 'https://cdn.pixabay.com/photo/2014/04/06/03/12/starfish-317511_640.jpg',
    })
    expect(pixabayChoice('', 'https://pixabay.com/get/x_1280.jpg').full).toBe('https://pixabay.com/get/x_1280.jpg')
  })

  it('Pastelki: prefers exact title over faces and compound titles; ignores caterpillar for cat', () => {
    const ranked = rankPastelkiItems('cat', [
      pk({ slug: 'buzka-kota', titleEn: 'cat face', category: 'buzki' }),
      pk({ slug: 'gasienica', titleEn: 'caterpillar', category: 'owady' }),
      pk({ slug: 'cat', titleEn: 'cat' }),
      pk({ slug: 'kot-idzie', titleEn: 'walking cat' }),
      pk({ slug: 'slady-kota', titleEn: 'cat tracks', category: 'natura' }),
    ])
    expect(ranked.map((x) => x.slug)).toEqual(['cat', 'kot-idzie', 'buzka-kota', 'slady-kota'])
    expect(titleHasKeywordWord('caterpillar', 'cat')).toBe(false)
    expect(titleHasKeywordWord('walking cat', 'cat')).toBe(true)
  })

  it('Pastelki: loads club library once and returns ranked choices', async () => {
    clearPastelkiCatalogCache()
    let calls = 0
    const fetchJson = async (url: string) => {
      calls += 1
      expect(url).toContain('pastelki.club/api/library')
      return {
        items: [
          {
            slug: 'apple',
            name_en: 'apple',
            category: 'jedzenie',
            png_url: '/files/apple/apple-v1.png',
            svg_url: '/files/apple/apple-v1.svg',
          },
          {
            slug: 'red-apple',
            name_en: 'red apple',
            category: 'jedzenie',
            png_url: '/files/red-apple/red-apple-v1.png',
            svg_url: '/files/red-apple/red-apple-v1.svg',
          },
        ],
      }
    }
    const first = await pastelkiChoices('apple', fetchJson, 2)
    const second = await pastelkiChoices('apple', fetchJson, 2)
    expect(calls).toBe(1)
    expect(first).toEqual([
      pastelkiChoice(
        pk({
          slug: 'apple',
          titleEn: 'apple',
          category: 'jedzenie',
          pngUrl: 'https://pastelki.club/files/apple/apple-v1.png',
          svgUrl: 'https://pastelki.club/files/apple/apple-v1.svg',
        }),
      ),
      pastelkiChoice(
        pk({
          slug: 'red-apple',
          titleEn: 'red apple',
          category: 'jedzenie',
          pngUrl: 'https://pastelki.club/files/red-apple/red-apple-v1.png',
          svgUrl: 'https://pastelki.club/files/red-apple/red-apple-v1.svg',
        }),
      ),
    ])
    expect(second).toEqual(first)
    clearPastelkiCatalogCache()
  })

  it('Clipart.Free: parses png_urls, filters by title word, skips without a key', async () => {
    expect(
      parseClipartFreeResults({
        results: [
          {
            title: 'Black Cat Silhouette',
            svg_url: 'https://clipart.free/media/cat.svg',
            png_urls: { '800': 'https://clipart.free/media/cat-800.png', '200': 'https://clipart.free/media/cat-200.png' },
          },
          { title: 'Caterpillar', svg_url: 'https://clipart.free/media/caterpillar.svg', png_urls: {} },
        ],
      }),
    ).toEqual([
      {
        title: 'Black Cat Silhouette',
        svgUrl: 'https://clipart.free/media/cat.svg',
        pngUrl: 'https://clipart.free/media/cat-800.png',
      },
      {
        title: 'Caterpillar',
        svgUrl: 'https://clipart.free/media/caterpillar.svg',
        pngUrl: 'https://clipart.free/media/caterpillar.svg',
      },
    ])

    expect(await clipartFreeChoices('cat', async () => ({ results: [] }), { limit: 2 })).toEqual([])

    const fetchJson = async () => ({
      results: [
        {
          title: 'Cat',
          svg_url: 'https://clipart.free/media/cat.svg',
          png_urls: { '800': 'https://clipart.free/media/cat-800.png' },
        },
        {
          title: 'Caterpillar Drawing',
          svg_url: 'https://clipart.free/media/caterpillar.svg',
          png_url: 'https://clipart.free/media/caterpillar.png',
        },
      ],
    })
    expect(await clipartFreeChoices('cat', fetchJson, { limit: 3, apiKey: 'test-key' })).toEqual([
      clipartFreeChoice({
        title: 'Cat',
        svgUrl: 'https://clipart.free/media/cat.svg',
        pngUrl: 'https://clipart.free/media/cat-800.png',
      }),
    ])
  })

  it('merges pretty libraries first, then pictograms, emoji, and stock', () => {
    expect(
      mergePictureChoices(
        {
          pastelki: [c('pk1'), c('pk2'), c('pk3')],
          clipart: [c('cf1'), c('cf2')],
          arasaac: [c('a1'), c('a2'), c('a3')],
          fluent: [c('e1'), c('e2')],
          pixabay: [c('p1'), c('p2'), c('p3')],
        },
        5,
      ).map((x) => x.full),
    ).toEqual(['f-pk1', 'f-pk2', 'f-cf1', 'f-cf2', 'f-a1'])
    expect(
      mergePictureChoices({ arasaac: [], fluent: [c('e1'), c('e2')], pixabay: [c('p1')] }, 5).map((x) => x.full),
    ).toEqual(['f-e1', 'f-p1', 'f-e2'])
  })
})
