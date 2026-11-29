import type JSZip from 'jszip'
import { backupManifestName, backupMediaTag, backupRecord, backupVersion, maxRestoreBytes } from '../../../shared/backup'
import { encodeBytes } from '../../storage/portable'

export async function readBackupZip(zip: JSZip) {
  // shortcut: restore still builds one snapshot in memory, switch to a streamed restore for larger archives.
  let remaining = maxRestoreBytes
  const usedFiles = new Set<string>()

  function readEntry(path: string): Promise<Uint8Array<ArrayBuffer>> {
    const entry = zip.file(path)
    if (!entry || (entry.unsafeOriginalName && entry.unsafeOriginalName !== path) || usedFiles.has(path)) {
      throw new Error(`Missing or invalid backup file: ${path}`)
    }
    usedFiles.add(path)
    // JSZip exposes the browser stream at runtime. Its bundled types only declare it for generation.
    const stream = (entry as JSZip.JSZipObject & {
      internalStream(type: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array>
    }).internalStream('uint8array')

    return new Promise((resolve, reject) => {
      const chunks: Uint8Array[] = []
      let size = 0
      stream.on('data', chunk => {
        remaining -= chunk.length
        if (remaining < 0) {
          stream.pause()
          reject(new Error('The backup is too large to restore in the browser.'))
          return
        }
        size += chunk.length
        chunks.push(chunk)
      }).on('error', reject).on('end', () => {
        const bytes = new Uint8Array(size)
        let offset = 0
        for (const chunk of chunks) {
          bytes.set(chunk, offset)
          offset += chunk.length
        }
        resolve(bytes)
      }).resume()
    })
  }

  const readJson = async (path: string): Promise<unknown> =>
    JSON.parse(new TextDecoder().decode(await readEntry(path)))
  if (!zip.file(backupManifestName)) return readJson('eephone.json')

  const manifest = await readJson(backupManifestName)
  if (!backupRecord(manifest) || manifest.format !== 'phone-backup' || (manifest.version !== 2 && manifest.version !== backupVersion) ||
      typeof manifest.partial !== 'boolean' || typeof manifest.revision !== 'number' ||
      !Number.isSafeInteger(manifest.revision) || manifest.revision < 0 || !backupRecord(manifest.tables)) {
    throw new Error('Invalid Phone backup manifest.')
  }

  const mediaFiles = new Map<string, string>()
  async function hydrate(value: unknown): Promise<unknown> {
    if (Array.isArray(value)) {
      const array = []
      for (const entry of value) array.push(await hydrate(entry))
      return array
    }
    if (!backupRecord(value)) return value
    if (!Object.hasOwn(value, backupMediaTag)) return hydrateRecord(value)
    const { [backupMediaTag]: kind, path, prefix } = value
    if (kind === 'record' && backupRecord(value.record)) return hydrateRecord(value.record)
    const match = typeof path === 'string' && /^media\/(?:[\p{L}\p{M}\p{N} _-]+\/){1,3}([a-f0-9]{64})\.[a-z0-9]{1,10}$/u.exec(path)
    if (typeof path !== 'string' || !match || (kind !== 'base64' &&
      (kind !== 'data-url' || typeof prefix !== 'string' || !/^data:[\w.+-]+\/[\w.+-]+;base64,$/i.test(prefix)))) {
      throw new Error('Invalid reference to a backup media file.')
    }
    let base64 = mediaFiles.get(path)
    if (base64 === undefined) {
      const bytes = await readEntry(path)
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
      const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('')
      if (hash !== match[1]) throw new Error(`Damaged backup media: ${path}`)
      base64 = encodeBytes(bytes)
      mediaFiles.set(path, base64)
    }
    return kind === 'data-url' ? prefix + base64 : base64
  }

  async function hydrateRecord(value: Record<string, unknown>) {
    const entries: [string, unknown][] = []
    for (const [key, entry] of Object.entries(value)) entries.push([key, await hydrate(entry)])
    return Object.fromEntries(entries)
  }

  async function readObject(path: string) {
    const data = await hydrate(await readJson(path))
    if (!backupRecord(data)) throw new Error(`Invalid backup file: ${path}`)
    return data
  }

  const tables: [string, unknown][] = []
  for (const [name, entry] of Object.entries(manifest.tables)) {
    if (name !== 'chats') {
      const tableName = typeof entry === 'string' && /^data\/(?:[a-z-]+\/)?([a-zA-Z][a-zA-Z0-9]*)\.json$/.exec(entry)?.[1]
      if (typeof entry !== 'string' || tableName !== name) throw new Error('Invalid backup table.')
      tables.push([name, await readObject(entry)])
      continue
    }
    if (!backupRecord(entry) || !Array.isArray(entry.entries) || typeof entry.nextId !== 'number' ||
        !Number.isSafeInteger(entry.nextId) || entry.nextId < 1) throw new Error('Invalid backup chat list.')
    const rows: unknown[] = []
    for (const files of entry.entries) {
      if (!backupRecord(files) || typeof files.chat !== 'string' || !/^chats\/[\p{L}\p{M}\p{N} _-]+\.json$/u.test(files.chat) ||
          (files.character !== undefined && files.character !== 'characters/' + files.chat.slice('chats/'.length))) {
        throw new Error('Invalid backup chat reference.')
      }
      let chat = await readObject(files.chat)
      if (Boolean(chat.isGroup) === Boolean(files.character)) throw new Error('Invalid backup chat profile.')
      if (typeof files.character === 'string') {
        const { settings, ...profile } = await readObject(files.character)
        if (Object.keys(profile).some(key => !['name', 'originalName', 'characterCard'].includes(key))) {
          throw new Error('Invalid backup character profile.')
        }
        chat = { ...chat, ...profile }
        if (settings !== undefined) {
          if (!backupRecord(settings) || !backupRecord(chat.settings)) throw new Error('Invalid backup character settings.')
          if (Object.keys(settings).some(key => !['aiAvatar', 'aiPersona', 'avatarGallery', 'aiAvatarLibrary'].includes(key))) {
            throw new Error('Invalid backup character settings.')
          }
          chat.settings = { ...chat.settings, ...settings }
        }
      }
      rows.push(chat)
    }
    tables.push([name, { nextId: entry.nextId, rows }])
  }
  return { version: 1, revision: manifest.revision, partial: manifest.partial, tables: Object.fromEntries(tables) }
}
