import type { StoredRow } from '../../../shared/storage'
import type { LocationSettings } from '../chat/location'
import { imageSource } from '../../runtime/files'

export type Persona = StoredRow & LocationSettings & { id: string; name?: string; avatar: string; persona: string }
type Entry = { row: Persona; avatarFile?: string }
type PersonaImport = { entries: Entry[]; defaultId?: string }

const format = 'eephone-personas'
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

function validName(value: unknown): value is string {
  return typeof value === 'string' && !/[<>"]/.test(value)
}

export function exportPersonas(personas: Persona[], defaultId: unknown) {
  return {
    format, version: 1, defaultId: personas.find(row => row.id === defaultId)?.id,
    personas: personas.map(({ id, name, avatar, persona, location, timeZone }) => ({ id, name, avatar, persona, location, timeZone })),
  }
}

export function readPersonaImport(data: unknown): PersonaImport {
  if (!isRecord(data)) throw new Error('Choose an eephone or SillyTavern persona backup.')
  if (data.format === format) {
    if (data.version !== 1 || !Array.isArray(data.personas)) throw new Error('Unsupported eephone persona backup.')
    const ids = new Set<string>()
    const entries = data.personas.map((row: unknown): Entry => {
      if (!isRecord(row) || typeof row.id !== 'string' || !row.id || ids.has(row.id) ||
        (row.name !== undefined && !validName(row.name)) || typeof row.persona !== 'string' ||
        typeof row.avatar !== 'string' || (row.avatar !== '' && !imageSource(row.avatar)) ||
        (row.location !== undefined && typeof row.location !== 'string') ||
        (row.timeZone !== undefined && typeof row.timeZone !== 'string')) {
        throw new Error('The backup contains an invalid or duplicate persona.')
      }
      const { id, name, avatar, persona, location, timeZone } = row
      ids.add(id)
      return { row: { id, name, avatar, persona, location, timeZone } }
    })
    return { entries, defaultId: typeof data.defaultId === 'string' ? data.defaultId : undefined }
  }

  if (!isRecord(data.personas) || !isRecord(data.persona_descriptions)) {
    throw new Error('Choose an eephone or SillyTavern persona backup.')
  }
  const descriptions = data.persona_descriptions
  const entries = Object.entries(data.personas).map(([avatarFile, name]): Entry => {
    if (!avatarFile || !validName(name) || !name.trim()) throw new Error('The SillyTavern backup contains an invalid persona name.')
    const descriptor = Object.hasOwn(descriptions, avatarFile) ? descriptions[avatarFile] : undefined
    return { avatarFile, row: {
      id: 'sillytavern:' + avatarFile, name: name.trim(), avatar: '',
      persona: isRecord(descriptor) && typeof descriptor.description === 'string' ? descriptor.description : '',
    } }
  })
  return { entries, defaultId: typeof data.default_persona === 'string' ? 'sillytavern:' + data.default_persona : undefined }
}

function sameDetails(a: Persona, b: Persona) {
  return a.name === b.name && a.persona === b.persona &&
    (a.location || '') === (b.location || '') && (a.timeZone || '') === (b.timeZone || '')
}

export function mergePersonaImport(current: Persona[], { entries, defaultId }: PersonaImport) {
  const rows = new Map(current.map(row => [row.id, row]))
  const added: Persona[] = []
  const updated: Persona[] = []
  let preferred: string | undefined
  for (const { row, avatarFile } of entries) {
    const existing = rows.get(row.id)
    const detailsMatch = existing && sameDetails(existing, row)
    let id = row.id
    if (!existing) {
      added.push(row)
      rows.set(id, row)
    } else if (detailsMatch && avatarFile && !existing.avatar && row.avatar) {
      const withAvatar = { ...existing, avatar: row.avatar }
      updated.push(withAvatar)
      rows.set(id, withAvatar)
    } else if (!detailsMatch || (existing.avatar !== row.avatar && (!avatarFile || row.avatar))) {
      const copy = [...rows.values()].find(candidate => sameDetails(candidate, row) && candidate.avatar === row.avatar)
      if (copy) id = copy.id
      else {
        id = crypto.randomUUID()
        const next = { ...row, id }
        added.push(next)
        rows.set(id, next)
      }
    }
    if (row.id === defaultId) preferred = id
  }
  return { added, updated, preferred }
}
