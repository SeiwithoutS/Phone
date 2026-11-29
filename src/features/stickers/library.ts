import { runtime } from '../../legacy/runtime/state.js'
import { fileDataUrl, imageSource } from '../../runtime/files'
import type { StoredRow } from '../../../shared/storage'
import type { ChatContact } from '../chat/model'
import type { LocalDatabase } from '../../storage/database'

export type StickerCategoryId = string | number
export type Sticker = StoredRow & {
  id: string; name: string; url: string; categoryId?: StickerCategoryId | null; chatIds?: string[]; createdAt?: number
}
export type StickerFolder = { name: string; color: string; cover: string }
export type StickerCategory = StoredRow & {
  id: StickerCategoryId; name: string; color?: string; cover?: string; createdAt?: number; githubPackId?: string
}
export type StickerInput = Pick<Sticker, 'name' | 'url'>
export type StickerCreationFilter = { order: 'newest' | 'oldest'; from: string; through: string }

function localDay(value: string, nextDay = false) {
  if (!value) return undefined
  const date = new Date(value + 'T00:00:00')
  if (nextDay) date.setDate(date.getDate() + 1)
  const timestamp = date.getTime()
  return Number.isFinite(timestamp) ? timestamp : undefined
}

export function filterByStickerCreation<T extends { createdAt?: number }>(items: T[], filter: StickerCreationFilter) {
  const from = localDay(filter.from)
  const until = localDay(filter.through, true)
  const direction = filter.order === 'newest' ? -1 : 1
  const timestamp = ({ createdAt }: T) =>
    typeof createdAt === 'number' && Number.isFinite(createdAt) && createdAt > 0 ? createdAt : 0
  const matches = from === undefined && until === undefined ? [...items] : items.filter(item => {
    const time = timestamp(item)
    return time > 0 && time >= (from ?? -Infinity) && time < (until ?? Infinity)
  })
  return matches.sort((a, b) => direction * (timestamp(a) - timestamp(b)))
}

export function stickerFolderColor(value: unknown) {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : '#9ca9dc'
}

export function stickerFolderCover(value: unknown) {
  return typeof value === 'string' && value.startsWith('data:') ? imageSource(value) : ''
}

export function categoryKey(categoryId?: StickerCategoryId | null) {
  return categoryId == null ? '' : String(categoryId)
}

export function assignedStickers(stickers: Sticker[], chat?: ChatContact) {
  if (!chat) return []
  const categoryIds = chat.settings?.stickerCategoryIds ?? []
  const categories = new Set(categoryIds.map(categoryKey))
  return stickers.filter(sticker => sticker.chatIds?.includes(chat.id) || categories.has(categoryKey(sticker.categoryId)))
}

export function parseStickerLinks(text: string) {
  const stickers: StickerInput[] = []
  let skipped = 0
  for (const line of text.split(/\r?\n/)) {
    const value = line.trim()
    if (!value) continue
    const link = value.match(/^(.+?)[:：]\s*(https?:\/\/.+)$/i)
    const shorthand = !link && (value.match(/^(.+?)\s+([\w.-]+\.[\w]+)$/) ?? value.match(/^([\u4e00-\u9fff]+)([\w.-]+\.[\w]+)$/))
    const name = (link?.[1] || (shorthand && shorthand[1]) || '').trim()
    const url = imageSource(link?.[2] || (shorthand ? 'https://files.catbox.moe/' + shorthand[2] : ''))
    if (name && url) stickers.push({ name, url })
    else skipped++
  }
  return { stickers, skipped }
}

export async function readStickerFile(file: File): Promise<StickerInput> {
  const url = imageSource(await fileDataUrl(file))
  if (!url) throw new Error('Unsupported image: ' + file.name)
  const image = new Image()
  image.src = url
  await image.decode().catch(() => { throw new Error('Unreadable image: ' + file.name) })
  return { name: file.name.replace(/\.[^.]+$/, '').trim() || file.name, url }
}

export async function loadStickers(database: LocalDatabase) {
  const stickers = await database.userStickers.toArray() as Sticker[]
  runtime.state.userStickers = stickers
  return stickers
}

async function addStickerRows(table: LocalDatabase['userStickers'], stickers: StickerInput[], categoryId: StickerCategoryId) {
  const createdAt = Date.now()
  await table.bulkAdd(stickers.map(sticker => ({ ...sticker, id: 'sticker_' + crypto.randomUUID(), categoryId, createdAt })))
}

export async function importStickers(database: LocalDatabase, stickers: StickerInput[], categoryId: StickerCategoryId) {
  if (!stickers.length) return
  await database.transaction('rw', database.stickerCategories, database.userStickers, async tx => {
    if (!await tx.stickerCategories.get(categoryId)) throw new Error('Choose an existing folder before importing stickers.')
    await addStickerRows(tx.userStickers, stickers, categoryId)
  })
}

export async function installStickerPack(database: LocalDatabase, githubPackId: string, folder: StickerFolder, stickers: StickerInput[]) {
  return database.transaction('rw', database.stickerCategories, database.userStickers, async tx => {
    const folders = await tx.stickerCategories.toArray() as StickerCategory[]
    if (folders.some(category => category.githubPackId === githubPackId)) throw new Error('This pack is already installed.')
    const usedNames = new Set(folders.map(category => category.name.toLowerCase()))
    let name = folder.name
    for (let number = 1; usedNames.has(name.toLowerCase()); number++) {
      const suffix = number === 1 ? ' (GitHub)' : ` (GitHub ${number})`
      name = folder.name.slice(0, 60 - suffix.length).trimEnd() + suffix
    }
    const id = await tx.stickerCategories.add({ ...folder, name, githubPackId, createdAt: Date.now() })
    if (id === undefined) throw new Error('Could not create the sticker folder.')
    await addStickerRows(tx.userStickers, stickers, id)
    return name
  })
}

export async function saveSticker(database: LocalDatabase, { id, name, url, categoryId, chatIds }: Sticker) {
  await database.transaction('rw', database.stickerCategories, database.userStickers, async tx => {
    if (categoryId == null || !await tx.stickerCategories.get(categoryId)) throw new Error('Choose an existing folder.')
    if (!await tx.userStickers.update(id, { name, url, categoryId, chatIds: chatIds ?? [] })) {
      throw new Error('This sticker is no longer available.')
    }
  })
}

export async function createStickerCategory(database: LocalDatabase, folder: StickerFolder) {
  return database.transaction('rw', database.stickerCategories, async tx => {
    if (await tx.stickerCategories.where('name').equalsIgnoreCase(folder.name).first()) {
      throw new Error('A folder with this name already exists.')
    }
    return await tx.stickerCategories.add({ ...folder, createdAt: Date.now() }) as StickerCategoryId
  })
}

type ChatTable = LocalDatabase['chats']

type LegacyStickerSettings = ChatContact['settings'] & { stickerCategoryId?: StickerCategoryId }

function linkedCategories(settings?: LegacyStickerSettings) {
  return settings?.stickerCategoryIds ?? (settings?.stickerCategoryId == null ? [] : [settings.stickerCategoryId])
}

export async function recoverStickerFolders(database: LocalDatabase) {
  await database.transaction('rw', database.stickerCategories, database.userStickers, database.chats, async tx => {
    const folders = await tx.stickerCategories.toArray() as StickerCategory[]
    const known = new Set(folders.map(folder => categoryKey(folder.id)))
    const orphaned = await tx.userStickers.toCollection().filter(row => !known.has(categoryKey(row.categoryId as StickerCategoryId))).toArray() as Sticker[]
    if (!orphaned.length) return

    const names = new Set(folders.map(folder => folder.name.toLowerCase()))
    let name = 'Recovered stickers'
    for (let number = 2; names.has(name.toLowerCase()); number++) name = `Recovered stickers (${number})`
    const newId = await tx.stickerCategories.add({ name, createdAt: Date.now() }) as StickerCategoryId
    const previousKey = (sticker: Sticker) => categoryKey(sticker.categoryId) || 'uncategorized'
    const missing = new Set(orphaned.map(previousKey))
    const directLinks = new Map<string, string[]>()

    for (const chat of await tx.chats.toArray() as ChatContact[]) {
      const settings: LegacyStickerSettings = { ...chat.settings }
      const current = linkedCategories(settings)
      const linked = new Set(current.map(categoryKey).filter(key => missing.has(key)))
      if (!linked.size) continue
      settings.stickerCategoryIds = current.filter(id => !linked.has(categoryKey(id)))
      delete settings.stickerCategoryId
      if (linked.size === missing.size) settings.stickerCategoryIds.push(newId)
      else for (const key of linked) directLinks.set(key, [...(directLinks.get(key) ?? []), chat.id])
      await tx.chats.update(chat.id, { settings })
    }

    await tx.userStickers.bulkPut(orphaned.map(sticker => {
      const extraChats = directLinks.get(previousKey(sticker))
      return { ...sticker, categoryId: newId, ...(extraChats && { chatIds: [...new Set([...(sticker.chatIds ?? []), ...extraChats])] }) }
    }))
  })
}

async function setCategoryLinks(table: ChatTable, id: StickerCategoryId, selected: string[]) {
  const changes: Array<[string, StickerCategoryId[]]> = []
  const wanted = new Set(selected)
  for (const chat of await table.toArray() as ChatContact[]) {
    const current = linkedCategories(chat.settings)
    const bound = current.some(value => categoryKey(value) === categoryKey(id))
    if (bound === wanted.has(chat.id)) continue
    const next = bound ? current.filter(value => categoryKey(value) !== categoryKey(id)) : [...current, id]
    const settings: LegacyStickerSettings = { ...chat.settings, stickerCategoryIds: next }
    delete settings.stickerCategoryId
    await table.update(chat.id, { settings })
    changes.push([chat.id, next])
  }
  return changes
}

function updateRuntimeLinks(changes: Array<[string, StickerCategoryId[]]>) {
  for (const [chatId, categories] of changes) {
    const chat = runtime.state.chats[chatId]
    if (chat) chat.settings.stickerCategoryIds = categories
  }
}

export async function updateStickerCategory(database: LocalDatabase, id: StickerCategoryId, folder: StickerFolder) {
  await database.transaction('rw', database.stickerCategories, async tx => {
    const existing = await tx.stickerCategories.where('name').equalsIgnoreCase(folder.name).first()
    if (existing && existing.id !== id) throw new Error('A folder with this name already exists.')
    if (!await tx.stickerCategories.update(id, folder)) throw new Error('This folder is no longer available.')
  })
}

export async function assignStickerCategory(database: LocalDatabase, id: StickerCategoryId, selected: string[]) {
  const applied = await database.transaction('rw', database.chats, database.stickerCategories, async tx => {
    if (!await tx.stickerCategories.get(id)) throw new Error('This folder is no longer available.')
    return setCategoryLinks(tx.chats, id, selected)
  })
  updateRuntimeLinks(applied)
}

export async function deleteStickerCategory(database: LocalDatabase, id: StickerCategoryId, destination?: StickerCategoryId) {
  const applied = await database.transaction('rw', database.stickerCategories, database.userStickers, database.chats, async tx => {
    const contents = tx.userStickers.toCollection().filter(row => categoryKey(row.categoryId as StickerCategoryId) === categoryKey(id))
    if (await contents.count()) {
      if (destination == null || categoryKey(destination) === categoryKey(id) || !await tx.stickerCategories.get(destination)) {
        throw new Error('Choose another folder for these stickers before deleting this folder.')
      }
      await contents.modify({ categoryId: destination })
    }
    await tx.stickerCategories.delete(id)
    return setCategoryLinks(tx.chats, id, [])
  })
  updateRuntimeLinks(applied)
}
