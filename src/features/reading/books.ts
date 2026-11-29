import type { Key, StoredRow } from '../../../shared/storage'
import type { LocalDatabase } from '../../storage/database'
import { openImageArchive } from '../../runtime/dependencies'
import { fileDataUrl, imageSource } from '../../runtime/files'

export type BookDraft = {
  title: string
  author: string
  description: string
  cover: string
  icon: string
  spineWidth: number
  spineHeight?: number
  content: string
}

export type BookHighlight = { start: number; end: number }
export type Book = BookDraft & { id: Key; page: number; highlights: BookHighlight[] }

export const highlightKey = ({ start, end }: BookHighlight) => `${start}:${end}`

export const bookSpineWidth = { min: 32, max: 96, initial: 51 }
export const bookSpineHeight = { min: 80, max: 136 }
const defaultSpineHeights = [121, 127, 115, 121, 126, 113]

export function displayedSpineHeight(index: number, height?: number) {
  return height ?? defaultSpineHeights[index % defaultSpineHeights.length]
}

function readSpineSize(value: unknown, { min, max }: { min: number; max: number }) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.min(max, Math.max(min, Math.round(value)))
}

export const emptyBook: BookDraft = {
  title: '', author: '', description: '', cover: '', icon: '', spineWidth: bookSpineWidth.initial, content: '',
}

export const bookFileTypes = '.txt,.epub,text/plain,application/epub+zip'
export const bookSettingsId = 'main'
export const excerptLimit = 2400
const maxBookLength = 8 * 1024 * 1024

function readHighlights(value: unknown, content: string) {
  const highlights = new Map<string, BookHighlight>()
  if (Array.isArray(value)) {
    for (const range of value) {
      if (!Number.isSafeInteger(range?.start) || !Number.isSafeInteger(range?.end) ||
          range.start < 0 || range.end > content.length || range.end <= range.start ||
          range.end - range.start > excerptLimit || !content.slice(range.start, range.end).trim()) continue
      const highlight = { start: range.start, end: range.end }
      highlights.set(highlightKey(highlight), highlight)
    }
  }
  return [...highlights.values()].sort((a, b) => a.start - b.start || a.end - b.end)
}

export function bookFromStorage(row: StoredRow): Book {
  const get = (key: keyof Omit<BookDraft, 'spineWidth' | 'spineHeight'>) => typeof row[key] === 'string' ? row[key] as string : ''
  // Older books saved progress in groups of 15 lines. Map it onto the new pages.
  const content = get('content')
  const legacyPage = Number.isSafeInteger(row.currentPage) ? Number(row.currentPage) : 0
  let page = Number.isSafeInteger(row.page) ? Number(row.page) : 0
  if (!Number.isSafeInteger(row.page) && legacyPage > 0) {
    const lineBreak = /\r\n?|\n/g
    let offset = 0
    for (let line = 0; line < legacyPage * 15; line++) {
      if (!lineBreak.test(content)) {
        offset = content.length
        break
      }
      offset = lineBreak.lastIndex
    }
    const leadingSpace = /\s*/y
    leadingSpace.lastIndex = offset
    leadingSpace.test(content)
    page = bookPages(content).findLastIndex(({ start }) => start <= leadingSpace.lastIndex)
  }
  return {
    id: row.id, title: get('title') || 'Untitled book', author: get('author'), description: get('description'),
    cover: imageSource(get('cover')), icon: imageSource(get('icon')),
    spineWidth: readSpineSize(row.spineWidth, bookSpineWidth) ?? bookSpineWidth.initial,
    spineHeight: readSpineSize(row.spineHeight, bookSpineHeight),
    content, page: Math.max(0, page),
    highlights: readHighlights(row.highlights, content),
  }
}

export async function changeBookHighlight(database: LocalDatabase, book: Book, range: BookHighlight, remove: boolean) {
  return database.transaction('rw', database.readingLibrary, async tx => {
    const row = await tx.readingLibrary.get(book.id)
    if (!row || row.content !== book.content) throw new Error('This book changed. Reopen it before editing highlights.')
    const key = highlightKey(range)
    const current = readHighlights(row.highlights, book.content)
    const next = remove ? current.filter(item => highlightKey(item) !== key) : readHighlights([...current, range], book.content)
    if (next.length !== current.length) await tx.readingLibrary.update(book.id, { highlights: next })
    return next
  })
}

export async function loadBookCss(database: LocalDatabase) {
  const settings = await database.readingSettings.get(bookSettingsId)
  return typeof settings?.css === 'string' ? settings.css : ''
}

export async function loadBooks(database: LocalDatabase) {
  const [rows, css] = await Promise.all([database.readingLibrary.toArray(), loadBookCss(database)])
  return {
    books: rows.map(bookFromStorage).sort((a, b) => a.title.localeCompare(b.title)),
    css,
  }
}

export async function bookImage(file: Blob) {
  if (file.size > 4 * 1024 * 1024) throw new Error('Choose an image smaller than 4 MB.')
  const url = imageSource(await fileDataUrl(file))
  if (!url) throw new Error('Choose a PNG, JPEG, WebP, GIF, AVIF, BMP or ICO image.')
  return url
}

function decodeBookText(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer)
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  catch { return new TextDecoder('gbk').decode(bytes) }
}

function epubPath(base: string, href: string) {
  const origin = 'https://epub.invalid'
  const url = new URL(href, origin + '/' + base.split('/').map(encodeURIComponent).join('/'))
  if (url.origin !== origin) throw new Error('The EPUB references a file outside its archive.')
  return decodeURIComponent(url.pathname.slice(1))
}

async function readEpub(file: File): Promise<Partial<BookDraft>> {
  const archive = await openImageArchive(file)
  const parser = new DOMParser()
  const readXml = async (path: string) => {
    const entry = archive.file(path)
    if (!entry) throw new Error('This EPUB is missing a required file.')
    const xml = parser.parseFromString(await entry.async('string'), 'application/xml')
    if (xml.querySelector('parsererror')) throw new Error('This EPUB contains an unreadable chapter or index.')
    return xml
  }
  const container = await readXml('META-INF/container.xml')
  const index = container.getElementsByTagNameNS('*', 'rootfile')[0]?.getAttribute('full-path')
  if (!index) throw new Error('This EPUB has no reading index.')
  const packageXml = await readXml(epubPath('', index))
  const items = [...packageXml.getElementsByTagNameNS('*', 'item')]
  const manifest = new Map(items.map(item => [item.getAttribute('id'), item]))
  const chapters: string[] = []
  let length = 0
  for (const reference of packageXml.getElementsByTagNameNS('*', 'itemref')) {
    const item = manifest.get(reference.getAttribute('idref'))
    const href = item?.getAttribute('href')
    if (!href || item?.getAttribute('media-type') !== 'application/xhtml+xml') continue
    const chapter = await readXml(epubPath(index, href))
    const body = chapter.getElementsByTagNameNS('*', 'body')[0]
    if (!body) continue
    for (const element of body.querySelectorAll('script, style, nav')) element.remove()
    for (const element of body.querySelectorAll('br, p, h1, h2, h3, h4, li, div, blockquote, pre')) {
      element.after(chapter.createTextNode('\n'))
    }
    const text = (body.textContent ?? '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
    if (text) chapters.push(text)
    length += text.length + 2
    if (length > maxBookLength) throw new Error('This book is too large to import.')
  }
  const metadata = (name: string) => packageXml.getElementsByTagNameNS('*', name)[0]?.textContent?.trim() ?? ''
  const epub2CoverId = [...packageXml.getElementsByTagNameNS('*', 'meta')]
    .find(meta => meta.getAttribute('name') === 'cover')?.getAttribute('content')
  const coverItem = items.find(item => item.getAttribute('properties')?.split(/\s+/).includes('cover-image'))
    ?? (epub2CoverId ? manifest.get(epub2CoverId) : undefined)
  const coverHref = coverItem?.getAttribute('href')
  const coverType = coverItem?.getAttribute('media-type')
  let cover = ''
  if (coverHref && coverType?.startsWith('image/')) {
    const image = await archive.file(epubPath(index, coverHref))?.async('arraybuffer')
    if (image) cover = await bookImage(new Blob([image], { type: coverType })).catch(() => '')
  }
  return { content: chapters.join('\n\n'), author: metadata('creator'), description: metadata('description'), cover }
}

export async function importBookFile(file: File): Promise<BookDraft> {
  if (file.size > maxBookLength) throw new Error('Choose a book file smaller than 8 MB.')
  const extension = file.name.match(/\.(txt|epub)$/i)?.[0]
  if (!extension) throw new Error('Choose a TXT or EPUB file.')
  const imported = extension.toLowerCase() === '.epub' ? await readEpub(file)
    : { content: decodeBookText(await file.arrayBuffer()) }
  const content = imported.content?.replace(/\r\n?/g, '\n').trim() ?? ''
  if (!content) throw new Error('The file does not contain readable text.')
  return { ...emptyBook, ...imported, title: file.name.slice(0, -extension.length).trim(), content }
}

export function bookPages(content: string) {
  const pages: { start: number; text: string }[] = []
  const pageLength = 1800
  for (let start = 0; start < content.length;) {
    let end = Math.min(content.length, start + pageLength)
    if (end < content.length) {
      const tailStart = start + Math.floor(pageLength * 0.65) + 1
      const tail = content.slice(tailStart, end + 1)
      const breakAt = Math.max(tail.lastIndexOf('\n'), tail.lastIndexOf(' '))
      if (breakAt !== -1) end = tailStart + breakAt + 1
      else if (/[\uDC00-\uDFFF]/.test(content.charAt(end))) end--
    }
    const raw = content.slice(start, end)
    const left = raw.trimStart()
    const text = left.trimEnd()
    if (text) pages.push({ start: start + raw.length - left.length, text })
    start = end
  }
  return pages
}

export function bookPageParts(page: ReturnType<typeof bookPages>[number], highlights: BookHighlight[]) {
  const parts: { start: number; text: string; marked: boolean }[] = []
  const end = page.start + page.text.length
  let position = page.start
  function append(stop: number, marked: boolean) {
    if (stop <= position) return
    const text = page.text.slice(position - page.start, stop - page.start)
    const previous = parts.at(-1)
    if (previous?.marked === marked) previous.text += text
    else parts.push({ start: position, text, marked })
    position = stop
  }
  for (const highlight of highlights) {
    if (highlight.end <= position) continue
    if (highlight.start >= end) break
    append(highlight.start, false)
    append(Math.min(end, highlight.end), true)
  }
  append(end, false)
  return parts
}

export function randomBookExcerpt(pages: ReturnType<typeof bookPages>, previous: number) {
  if (pages.length === 0) return { page: 0, text: '' }
  const excludePrevious = pages.length > 1 && previous >= 0 && previous < pages.length
  let page = Math.floor(Math.random() * (pages.length - Number(excludePrevious)))
  if (excludePrevious && page >= previous) page++
  const parts = pages[page].text.split(/\n\s*\n/).map(part => part.trim()).filter(Boolean)
  return { page, text: parts[Math.floor(Math.random() * parts.length)] || pages[page].text }
}
