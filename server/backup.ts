import { createHash } from 'node:crypto'
import JSZip from 'jszip'
import { backupGroupByTable, backupManifestName, backupMediaTag, backupRecord, backupVersion } from '../shared/backup.js'
import type { BackupChatFiles, BackupManifest } from '../shared/backup.js'
import type { Snapshot, StoredRow, TableData } from '../shared/storage.js'

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/jfif': 'jpg', 'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico', 'image/svg+xml': 'svg', 'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a', 'audio/x-wav': 'wav', 'application/pdf': 'pdf',
}

function folderLabel(value: unknown, fallback: string) {
  if (typeof value !== 'string') return fallback
  const clean = value.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _-]/gu, '_').trim()
  const label = Array.from(clean).slice(0, 50).join('').trimEnd()
  if (/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i.test(label)) return '_' + label
  return label || fallback
}

function namedFolders(table: TableData | undefined, fallback: string) {
  const names = new Map<string, string>()
  const used = new Set(['_unsorted'])
  for (const { id, name } of table?.rows ?? []) {
    const label = folderLabel(name, fallback)
    let folder = label
    for (let suffix = 2; used.has(folder.toLowerCase()); suffix++) folder = `${label}-${suffix}`
    used.add(folder.toLowerCase())
    names.set(String(id), folder)
  }
  return names
}

export function createBackupZip(revision: Snapshot['revision'], tables: Record<string, unknown>, partial: boolean,
  folderTables: Pick<Snapshot['tables'], 'stickerCategories' | 'qzoneAlbums'> = tables) {
  const zip = new JSZip()
  const stickers = namedFolders(folderTables.stickerCategories, 'Sticker set')
  const albums = namedFolders(folderTables.qzoneAlbums, 'Album')

  function media(data: string, mime: string, area: string) {
    if (data.length % 4 !== 0 || !/^[\w+/]*={0,2}$/.test(data)) return
    const bytes = Buffer.from(data, 'base64')
    if (!bytes.length || bytes.toString('base64') !== data) return
    const [type, subtype] = mime.toLowerCase().split('/')
    const folder = type === 'image' ? 'images' : type === 'audio' ? 'audio' : type === 'video' ? 'video' : 'files'
    const extension = extensions[mime.toLowerCase()] ?? (/^[a-z0-9]{1,10}$/.test(subtype ?? '') ? subtype : 'bin')
    const hash = createHash('sha256').update(bytes).digest('hex')
    const directory = area.startsWith('stickers/') ? area : `${area}/${folder}`
    const path = `media/${directory}/${hash}.${extension}`
    if (!zip.file(path)) zip.file(path, bytes, { compression: 'STORE' })
    return path
  }

  function externalize(value: unknown, area: string): unknown {
    if (typeof value === 'string' && value.startsWith('data:')) {
      const separator = value.indexOf(',')
      const prefix = value.slice(0, separator + 1)
      const mime = /^data:([\w.+-]+\/[\w.+-]+);base64,$/i.exec(prefix)?.[1]
      const path = mime && media(value.slice(separator + 1), mime, area)
      if (path) return { [backupMediaTag]: 'data-url', path, prefix }
    }
    if (Array.isArray(value)) return value.map(item => externalize(item, area))
    if (!backupRecord(value)) return value
    const record = Object.fromEntries(Object.entries(value).map(([name, field]) => [name, externalize(field, area)]))
    if (Object.hasOwn(value, backupMediaTag)) return { [backupMediaTag]: 'record', record }
    const { $eephoneBinary: kind, data, type } = value
    if ((kind === 'blob' || kind === 'buffer') && typeof data === 'string') {
      const path = media(data, typeof type === 'string' ? type : '', area)
      if (path) record.data = { [backupMediaTag]: 'base64', path }
    }
    return record
  }

  function saveJson(path: string, value: unknown) {
    zip.file(path, JSON.stringify(value, null, 2))
    return path
  }

  function saveChat(row: StoredRow, index: number): BackupChatFiles {
    const stem = `${index + 1}-${folderLabel(row.name, 'Chat')}`
    const chatPath = `chats/${stem}.json`
    if (row.isGroup) return { chat: saveJson(chatPath, externalize(row, `chats/${stem}`)) }

    const { name, originalName, characterCard, ...chat } = row
    const character: Record<string, unknown> = { name, originalName, characterCard }
    if (backupRecord(chat.settings)) {
      const { aiAvatar, aiPersona, avatarGallery, aiAvatarLibrary, ...settings } = chat.settings
      character.settings = { aiAvatar, aiPersona, avatarGallery, aiAvatarLibrary }
      chat.settings = settings
    }
    return {
      chat: saveJson(chatPath, externalize(chat, `chats/${stem}`)),
      character: saveJson(`characters/${stem}.json`, externalize(character, `characters/${stem}`)),
    }
  }

  function saveTable(name: string, data: unknown) {
    const group = backupGroupByTable.get(name) ?? 'legacy'
    const path = `data/${group}/${name}.json`
    const table = data as TableData
    if (!Array.isArray(table?.rows)) return saveJson(path, externalize(data, group))
    const rows = table.rows.map((row, index) => {
      if (name === 'userStickers' || name === 'stickerCategories') {
        const folder = stickers.get(String(name === 'userStickers' ? row.categoryId : row.id)) ?? '_Unsorted'
        return externalize(row, `stickers/${folder}`)
      }
      if (name === 'qzonePhotos' || name === 'qzoneAlbums') {
        const folder = albums.get(String(name === 'qzonePhotos' ? row.albumId : row.id)) ?? '_Unsorted'
        return externalize(row, `albums/${folder}`)
      }
      if (name === 'readingLibrary') return externalize(row, `books/${index + 1}-${folderLabel(row.title, 'Book')}`)
      return externalize(row, name === 'musicLibrary' ? 'music' : group)
    })
    const { rows: _, ...metadata } = table
    const record = Object.fromEntries(Object.entries(metadata).map(([key, value]) => [key, externalize(value, group)]))
    record.rows = rows
    return saveJson(path, Object.hasOwn(metadata, backupMediaTag) ? { [backupMediaTag]: 'record', record } : record)
  }

  const manifest: BackupManifest = {
    format: 'phone-backup', version: backupVersion, revision, partial,
    tables: Object.fromEntries(Object.entries(tables).map(([name, data]) => {
      if (name !== 'chats') return [name, saveTable(name, data)]
      const { nextId, rows } = data as TableData
      return [name, { nextId, entries: rows.map(saveChat) }]
    })),
  }
  zip.file(backupManifestName, JSON.stringify(manifest, null, 2))
  return zip
}
