import type { TableName } from './storage.js'

export const backupManifestName = 'phone-backup.json'
export const backupVersion = 3
export const backupMediaTag = '$phoneBackupMedia'
export const maxRestoreBytes = 256 * 1024 * 1024

export const backupGroups = [
  ['chats', 'Chats and contacts', ['chats', 'qzoneGroups', 'memories', 'callRecords', 'npcs']],
  ['personas', 'Personas', ['personaPresets']],
  ['prompts', 'World Info and prompts', ['lorebooks', 'worldBooks', 'worldBookCategories', 'presets', 'presetCategories']],
  ['social', 'Social and albums', ['socialPosts', 'socialProfiles', 'socialNotifications', 'qzonePosts', 'qzoneSettings', 'qzoneAlbums', 'qzonePhotos', 'favorites']],
  ['stickers', 'Stickers and frames', ['userStickers', 'stickerCategories', 'customAvatarFrames']],
  ['appearance', 'Home and appearance', ['homeWidgets', 'appearancePresets', 'globalSettings']],
  ['shopping', 'Shopping', ['shoppingProducts', 'shoppingCategories']],
  ['bank', 'Bank and orders', ['bankAccounts', 'bankTransfers', 'marketOrders']],
  ['library', 'Music and reading', ['musicLibrary', 'readingLibrary', 'readingSettings']],
  ['calendar', 'Calendar', ['calendarEvents', 'calendarSettings']],
  ['settings', 'API and device settings', ['apiConfig', 'apiPresets', 'deviceSettings']],
] as const satisfies readonly (readonly [string, string, readonly TableName[]])[]

export const backupGroupByTable = new Map<string, string>(
  backupGroups.flatMap(([group, , tables]) => tables.map(table => [table, group] as const)),
)

export interface BackupChatFiles {
  chat: string
  character?: string
}

export interface BackupManifest {
  format: 'phone-backup'
  version: typeof backupVersion
  revision: number
  partial: boolean
  tables: Record<string, string | { nextId: number; entries: BackupChatFiles[] }>
}

export function backupRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
