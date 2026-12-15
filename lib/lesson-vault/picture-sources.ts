import type { LessonVaultPictureChoice } from '@/lib/lesson-vault/types'

/** Hosts the server may download vault pictures from (no open proxy). */
const PICTURE_HOSTS = [
  'static.arasaac.org',
  'api.iconify.design',
  'pixabay.com',
  'cdn.pixabay.com',
  'pastelki.club',
  'cdn.jsdelivr.net',
  'raw.githubusercontent.com',
  'clipart.free',
]

export function isAllowedPictureUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:') return false
    const host = u.hostname.toLowerCase()
    if (!PICTURE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return false
    // Keep broad CDNs scoped to known picture paths.
    if (host === 'cdn.jsdelivr.net' && !/\/pastelki-assets(?:@|\/)/.test(u.pathname)) return false
    if (host === 'raw.githubusercontent.com' && !u.pathname.includes('/tobob/pastelki-assets/')) return false
    return true
  } catch {
    return false
  }
}

export type FetchJson = (url: string) => Promise<unknown>

const ARASAAC_API = 'https://api.arasaac.org/v1/pictograms/en'
const ARASAAC_STATIC = 'https://static.arasaac.org/pictograms'

export function arasaacChoice(id: number): LessonVaultPictureChoice {
  return { thumb: `${ARASAAC_STATIC}/${id}/${id}_300.png`, full: `${ARASAAC_STATIC}/${id}/${id}_500.png` }
}

type ArasaacPictogram = { _id?: unknown; violence?: unknown }

function arasaacIds(data: unknown): number[] {
  if (!Array.isArray(data)) return []
  return (data as ArasaacPictogram[])
    .filter((p) => typeof p?._id === 'number' && p.violence !== true)
    .map((p) => p._id as number)
}

/**
 * ARASAAC learner pictograms for a keyword: exact matches first, then the fuzzy search
 * (only when `fuzzy`, since it can drift to another meaning).
 */
export async function arasaacChoices(
  keyword: string,
  fetchJson: FetchJson,
  opts: { limit: number; fuzzy: boolean },
): Promise<LessonVaultPictureChoice[]> {
  const k = keyword.trim().toLowerCase()
  if (!k) return []
  const ids = arasaacIds(await fetchJson(`${ARASAAC_API}/bestsearch/${encodeURIComponent(k)}`).catch(() => null))
  if (ids.length === 0 && opts.fuzzy) {
    ids.push(...arasaacIds(await fetchJson(`${ARASAAC_API}/search/${encodeURIComponent(k)}`).catch(() => null)))
  }
  return [...new Set(ids)].slice(0, opts.limit).map(arasaacChoice)
}

const ICONIFY = 'https://api.iconify.design'
const FLUENT = 'fluent-emoji-flat'
const SKIN_TONE = /-(light|medium-light|medium|medium-dark|dark)$/

export function fluentChoice(name: string): LessonVaultPictureChoice {
  return {
    thumb: `${ICONIFY}/${FLUENT}/${name}.svg?width=128&height=128`,
    full: `${ICONIFY}/${FLUENT}/${name}.svg?width=512&height=512`,
  }
}

/** Icon names containing the keyword as a word, or a simple form of it (Iconify's search is loose). */
export function relevantFluentNames(keyword: string, icons: readonly string[]): string[] {
  const k = keyword.trim().toLowerCase().replace(/\s+/g, '-')
  if (k.length < 2 || !/^[a-z-]+$/.test(k)) return []
  const form = new RegExp(`^${k}(s|es|ing|ning|ming|ping|ed|ped)?$`)
  const out: string[] = []
  for (const full of icons) {
    const name = full.startsWith(`${FLUENT}:`) ? full.slice(FLUENT.length + 1) : ''
    if (!name || SKIN_TONE.test(name)) continue
    if (name === k || name.split('-').some((p) => form.test(p))) out.push(name)
  }
  // Exact name, then the keyword as the last word ("person-running" over "running-shoe"), then shorter.
  const rank = (name: string) => (name === k ? 0 : form.test(name.split('-').at(-1) ?? '') ? 1 : 2)
  return out.sort((a, b) => rank(a) - rank(b) || a.length - b.length)
}

/** Fluent Emoji (Microsoft, MIT) icons for a keyword. */
export async function fluentChoices(
  keyword: string,
  fetchJson: FetchJson,
  limit: number,
): Promise<LessonVaultPictureChoice[]> {
  const k = keyword.trim().toLowerCase()
  if (k.length < 2) return []
  const data = (await fetchJson(
    `${ICONIFY}/search?query=${encodeURIComponent(k)}&prefix=${FLUENT}&limit=32`,
  ).catch(() => null)) as { icons?: unknown } | null
  const icons = Array.isArray(data?.icons) ? (data.icons as unknown[]).filter((x): x is string => typeof x === 'string') : []
  return relevantFluentNames(k, icons).slice(0, limit).map(fluentChoice)
}

/**
 * Pixabay API image links expire after about a day; the CDN 640 px copy (same path as the
 * 150 px preview) stays, so a later swap from the strip still works.
 */
export function pixabayChoice(thumbUrl: string, fullUrl: string): LessonVaultPictureChoice {
  const stable = /^https:\/\/cdn\.pixabay\.com\/.+_150\.(jpe?g|png)$/i.test(thumbUrl)
    ? thumbUrl.replace(/_150\.(jpe?g|png)$/i, '_640.$1')
    : fullUrl
  return { thumb: thumbUrl || stable, full: stable }
}

// --- Pastelki (kids pastel SVGs / PNGs, MIT) ---------------------------------

const PASTELKI_CLUB_LIBRARY = 'https://pastelki.club/api/library'
const PASTELKI_CDN_CATALOG = 'https://cdn.jsdelivr.net/gh/tobob/pastelki-assets@main/catalog.json'
const PASTELKI_CACHE_TTL_MS = 6 * 60 * 60_000

export type PastelkiCatalogItem = {
  slug: string
  titleEn: string
  category: string
  pngUrl: string
  svgUrl: string
}

type PastelkiCache = { expires: number; items: PastelkiCatalogItem[] }
let pastelkiCache: PastelkiCache | null = null

/** Test helper: clear the in-memory Pastelki catalog cache. */
export function clearPastelkiCatalogCache(): void {
  pastelkiCache = null
}

function absolutePastelkiUrl(raw: string): string {
  const t = raw.trim()
  if (!t) return ''
  if (t.startsWith('https://')) return t
  if (t.startsWith('/')) return `https://pastelki.club${t}`
  return ''
}

function parsePastelkiClubLibrary(data: unknown): PastelkiCatalogItem[] {
  const items = (data as { items?: unknown } | null)?.items
  if (!Array.isArray(items)) return []
  const out: PastelkiCatalogItem[] = []
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue
    const o = raw as Record<string, unknown>
    const slug = typeof o.slug === 'string' ? o.slug.trim() : ''
    const names = o.names && typeof o.names === 'object' ? (o.names as Record<string, unknown>) : null
    const titleEn =
      (typeof o.name_en === 'string' && o.name_en) ||
      (typeof names?.en === 'string' && names.en) ||
      (typeof o.name === 'string' && o.name) ||
      ''
    const pngUrl = absolutePastelkiUrl(typeof o.png_url === 'string' ? o.png_url : '')
    const svgUrl = absolutePastelkiUrl(typeof o.svg_url === 'string' ? o.svg_url : '')
    if (!slug || !titleEn.trim() || (!pngUrl && !svgUrl)) continue
    out.push({
      slug,
      titleEn: titleEn.trim(),
      category: typeof o.category === 'string' ? o.category : '',
      pngUrl: pngUrl || svgUrl,
      svgUrl: svgUrl || pngUrl,
    })
  }
  return out
}

function parsePastelkiCdnCatalog(data: unknown): PastelkiCatalogItem[] {
  const items = (data as { items?: unknown } | null)?.items
  if (!Array.isArray(items)) return []
  const out: PastelkiCatalogItem[] = []
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue
    const o = raw as Record<string, unknown>
    const slug = typeof o.slug === 'string' ? o.slug.trim() : ''
    const title = o.title && typeof o.title === 'object' ? (o.title as Record<string, unknown>) : null
    const titleEn = typeof title?.en === 'string' ? title.en.trim() : ''
    const pngUrl = typeof o.site_png_url === 'string' ? o.site_png_url.trim() : ''
    const svgUrl =
      (typeof o.site_svg_url === 'string' && o.site_svg_url.trim()) ||
      (typeof o.raw_url === 'string' && o.raw_url.trim()) ||
      ''
    if (!slug || !titleEn || (!pngUrl && !svgUrl)) continue
    out.push({
      slug,
      titleEn,
      category: typeof o.category === 'string' ? o.category : '',
      pngUrl: pngUrl || svgUrl,
      svgUrl: svgUrl || pngUrl,
    })
  }
  return out
}

export async function loadPastelkiCatalog(fetchJson: FetchJson): Promise<PastelkiCatalogItem[]> {
  if (pastelkiCache && pastelkiCache.expires > Date.now()) return pastelkiCache.items
  let items = parsePastelkiClubLibrary(await fetchJson(PASTELKI_CLUB_LIBRARY).catch(() => null))
  if (items.length === 0) {
    items = parsePastelkiCdnCatalog(await fetchJson(PASTELKI_CDN_CATALOG).catch(() => null))
  }
  if (items.length > 0) {
    pastelkiCache = { expires: Date.now() + PASTELKI_CACHE_TTL_MS, items }
  }
  return items
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function englishWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/** True when `keyword` (or a simple plural) appears as its own English word. */
export function titleHasKeywordWord(title: string, keyword: string): boolean {
  const k = keyword.trim().toLowerCase()
  if (k.length < 2) return false
  const form = new RegExp(`^${escapeRegExp(k)}(s|es)?$`)
  return englishWords(title).some((w) => form.test(w))
}

/**
 * Rank Pastelki hits for a flashcard: exact title, then short whole-subject titles,
 * then compounds that still contain the word. Demotes faces/tracks when a fuller match exists.
 */
export function rankPastelkiItems(keyword: string, items: readonly PastelkiCatalogItem[]): PastelkiCatalogItem[] {
  const k = keyword.trim().toLowerCase()
  if (k.length < 2) return []
  const form = new RegExp(`^${escapeRegExp(k)}(s|es)?$`)
  const scored: { item: PastelkiCatalogItem; score: number }[] = []
  for (const item of items) {
    const title = item.titleEn.trim().toLowerCase()
    const words = englishWords(title)
    if (!words.some((w) => form.test(w)) && item.slug.toLowerCase() !== k) continue
    let score = 40
    if (title === k || form.test(title)) score = 0
    else if (item.slug.toLowerCase() === k) score = 1
    else if (words.length <= 2 && form.test(words[words.length - 1] ?? '')) score = 8
    else if (form.test(words[words.length - 1] ?? '')) score = 16
    else score = 28
    if (/\b(face|faces|tracks|footprints)\b/.test(title) || item.category === 'buzki') score += 12
    score += Math.min(10, words.length)
    scored.push({ item, score })
  }
  scored.sort((a, b) => a.score - b.score || a.item.titleEn.length - b.item.titleEn.length)
  const seen = new Set<string>()
  const out: PastelkiCatalogItem[] = []
  for (const { item } of scored) {
    if (seen.has(item.slug)) continue
    seen.add(item.slug)
    out.push(item)
  }
  return out
}

export function pastelkiChoice(item: PastelkiCatalogItem): LessonVaultPictureChoice {
  const full = item.pngUrl || item.svgUrl
  const thumb = item.pngUrl || item.svgUrl
  return { thumb, full }
}

/** Soft kids illustrations from Pastelki (MIT). Catalog is cached in memory. */
export async function pastelkiChoices(
  keyword: string,
  fetchJson: FetchJson,
  limit: number,
): Promise<LessonVaultPictureChoice[]> {
  const items = await loadPastelkiCatalog(fetchJson)
  return rankPastelkiItems(keyword, items).slice(0, limit).map(pastelkiChoice)
}

// --- Clipart.Free (CC0 clipart search API) -----------------------------------

const CLIPART_FREE_SEARCH = 'https://clipart.free/api/clipart/search'

export type ClipartFreeHit = {
  title: string
  svgUrl: string
  pngUrl: string
}

function pickClipartPng(urls: unknown): string {
  if (!urls || typeof urls !== 'object') return ''
  const map = urls as Record<string, unknown>
  for (const key of ['800', '512', '400', '300', '200', '100']) {
    const v = map[key]
    if (typeof v === 'string' && v.startsWith('https://')) return v
  }
  for (const v of Object.values(map)) {
    if (typeof v === 'string' && v.startsWith('https://')) return v
  }
  return ''
}

/** Parse Clipart.Free search JSON into downloadable https URLs. */
export function parseClipartFreeResults(data: unknown): ClipartFreeHit[] {
  const results = (data as { results?: unknown } | null)?.results
  if (!Array.isArray(results)) return []
  const out: ClipartFreeHit[] = []
  for (const raw of results) {
    if (!raw || typeof raw !== 'object') continue
    const o = raw as Record<string, unknown>
    const title = typeof o.title === 'string' ? o.title.trim() : ''
    const svgUrl = typeof o.svg_url === 'string' && o.svg_url.startsWith('https://') ? o.svg_url : ''
    const pngDirect = typeof o.png_url === 'string' && o.png_url.startsWith('https://') ? o.png_url : ''
    const pngUrl = pngDirect || pickClipartPng(o.png_urls)
    if (!title || (!svgUrl && !pngUrl)) continue
    out.push({ title, svgUrl, pngUrl: pngUrl || svgUrl })
  }
  return out
}

export function clipartFreeChoice(hit: ClipartFreeHit): LessonVaultPictureChoice {
  const full = hit.pngUrl || hit.svgUrl
  return { thumb: full, full }
}

/**
 * Clipart.Free CC0 search. Requires `CLIPART_FREE_API_KEY`; returns [] without a key.
 * Keeps results whose title contains the keyword as a word.
 */
export async function clipartFreeChoices(
  keyword: string,
  fetchJson: FetchJson,
  opts: { limit: number; apiKey?: string | null },
): Promise<LessonVaultPictureChoice[]> {
  const k = keyword.trim().toLowerCase()
  const key = opts.apiKey?.trim()
  if (k.length < 2 || !key) return []
  const url =
    `${CLIPART_FREE_SEARCH}?q=${encodeURIComponent(k)}` +
    `&license=cc0&page=1&key=${encodeURIComponent(key)}`
  const hits = parseClipartFreeResults(await fetchJson(url).catch(() => null))
    .filter((h) => titleHasKeywordWord(h.title, k))
    .sort((a, b) => a.title.length - b.title.length)
  return hits.slice(0, opts.limit).map(clipartFreeChoice)
}

/**
 * Pretty kids art first (Pastelki / Clipart.Free), then meaning pictograms, emoji, Pixabay.
 * Empty lists do not consume slots.
 */
export function mergePictureChoices(
  lists: {
    pastelki?: LessonVaultPictureChoice[]
    clipart?: LessonVaultPictureChoice[]
    arasaac: LessonVaultPictureChoice[]
    fluent: LessonVaultPictureChoice[]
    pixabay: LessonVaultPictureChoice[]
  },
  max: number,
): LessonVaultPictureChoice[] {
  const pastelki = lists.pastelki ?? []
  const clipart = lists.clipart ?? []
  const quota = [
    pastelki.slice(0, 2),
    clipart.slice(0, 2),
    lists.arasaac.slice(0, 1),
    lists.fluent.slice(0, 1),
    lists.pixabay.slice(0, 1),
  ]
  const rest = [
    pastelki.slice(2),
    clipart.slice(2),
    lists.arasaac.slice(1),
    lists.fluent.slice(1),
    lists.pixabay.slice(1),
  ]
  const out: LessonVaultPictureChoice[] = []
  const seen = new Set<string>()
  for (const choice of [...quota.flat(), ...rest.flat()]) {
    if (out.length >= max) break
    if (seen.has(choice.full)) continue
    seen.add(choice.full)
    out.push(choice)
  }
  return out
}
