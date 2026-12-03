import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'
import JSZip from 'jszip'
import { createBackupZip } from '../build/server/backup.js'
import { encodePortable } from '../build/src/storage/portable.js'

// Load the browser modules with the same TypeScript resolution as the app.
const vite = await createServer({ configFile: false, appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false }, optimizeDeps: { noDiscovery: true } })
after(() => vite.close())

test('persona transfers restore SillyTavern backups and round-trip eephone details without replacing existing personas', async () => {
  const { exportPersonas, mergePersonaImport, readPersonaImport } = await vite.ssrLoadModule('/src/features/personas/transfer.ts')
  const sample = { personas: { 'first.png': 'Mai', 'second.png': 'Mai' },
    persona_descriptions: { 'first.png': { description: 'Hà Nội' } }, default_persona: 'first.png' }
  const st = readPersonaImport(sample)
  assert.deepEqual(st.entries.map(({ row, avatarFile }) => [row.name, row.persona, avatarFile]), [
    ['Mai', 'Hà Nội', 'first.png'], ['Mai', '', 'second.png'],
  ])
  const initial = mergePersonaImport([], st)
  assert.equal(initial.added.length, 2)
  assert.equal(initial.preferred, initial.added[0].id)
  assert.equal(mergePersonaImport(initial.added, readPersonaImport(sample)).added.length, 0)
  const avatar = 'data:image/png;base64,AAH//w=='
  const withAvatar = readPersonaImport(sample)
  withAvatar.entries[0].row.avatar = avatar
  const { updated } = mergePersonaImport(initial.added, withAvatar)
  assert.equal(updated[0].avatar, avatar)
  const row = { ...updated[0], location: 'Hà Nội', timeZone: 'Asia/Ho_Chi_Minh' }
  const exported = JSON.parse(JSON.stringify(exportPersonas([row], row.id)))
  assert.deepEqual(readPersonaImport(exported).entries[0].row, row)
  const edited = { ...row, persona: 'Current profile' }
  const merged = mergePersonaImport([edited], readPersonaImport(exported))
  assert.notEqual(merged.added[0].id, edited.id)
  assert.equal(merged.added[0].persona, 'Hà Nội')
  assert.equal(edited.persona, 'Current profile')
  assert.throws(() => readPersonaImport({ ...exported, personas: [row, row] }), /duplicate persona/)
})

test('restore distinguishes a valid empty backup from malformed or partial data', async () => {
  const { readBackup } = await vite.ssrLoadModule('/src/legacy/backup/backup.js')
  const tables = [{ name: 'chats' }]
  const read = fields => readBackup({ version: 1, revision: 0, ...fields }, tables)
  for (const invalid of [[], null, '', 0]) assert.throws(() => read({ tables: invalid }))
  assert.throws(() => read({ tables: {}, partial: 'true' }))
  assert.equal(read({ tables: {} }).records.size, 0)
  const partial = read({ partial: true, tables: { chats: { nextId: 2, rows: [] } } })
  assert.equal(partial.partial, true)
  assert.deepEqual(partial.records.get('chats'), [])
})

test('structured ZIP round trips chat, characters, separate media, and ordinary table data', async () => {
  const { readBackupZip } = await vite.ssrLoadModule('/src/features/backup/read-zip.ts')
  const { readBackup } = await vite.ssrLoadModule('/src/legacy/backup/backup.js')
  const image = 'data:image/png;base64,AAH//w=='
  const audio = new Blob([new Uint8Array([23, 17, 128, 255])], { type: 'audio/mpeg' })
  const original = await encodePortable({
    chats: { nextId: 1, rows: [
      { id: 'one', name: 'Mèo / bạn', originalName: 'Mèo', characterCard: { firstMessage: 'Chào bạn' },
        settings: { aiAvatar: image, aiPersona: 'Tester', theme: 'blue', avatarGallery: { photos: [image] } },
        history: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: image } }] }],
        chatSessions: [{ id: 'old', history: [{ content: 'Tin cũ' }] }],
        metadata: { $phoneBackupMedia: 'ordinary user data', text: image },
      },
      { id: 'group', name: 'Mèo / bạn', isGroup: true, settings: null, members: [{ id: 'one' }] },
      { id: 'empty', name: 'Name only' },
    ] },
    stickerCategories: { nextId: 5, rows: [
      { id: 1, name: 'Mongmong', cover: image }, { id: 2, name: 'mongmong' }, { id: 3, name: 'NUL' },
    ] },
    userStickers: { nextId: 1, rows: [
      { id: 'linked', categoryId: '1', url: 'https://example.invalid/emoji.png' },
      { id: 'local', categoryId: 1, url: image }, { id: 'second', categoryId: 2, url: image },
      { id: 'reserved', categoryId: 3, url: image }, { id: 'old', url: image },
    ] },
    qzoneAlbums: { nextId: 2, rows: [{ id: 1, name: 'Kỷ niệm', coverUrl: image }] },
    qzonePhotos: { nextId: 2, rows: [{ id: 1, albumId: 1, url: image }] },
    musicLibrary: { nextId: 1, rows: [{ id: 'main', playlist: [{ isLocal: true, src: audio }] }] },
    readingLibrary: { nextId: 8, rows: [{ id: 3, title: 'Sách', content: 'Dòng chữ', cover: image, highlights: [{ start: 0, end: 4 }] }] },
    calendarEvents: { nextId: 1, rows: [{ id: 'event', title: 'Lịch hẹn', date: '2031-11-11' }] },
  })
  const zip = await JSZip.loadAsync(await createBackupZip(3, original, false).generateAsync({ type: 'nodebuffer' }))
  const media = Object.keys(zip.files).filter(path => path.startsWith('media/') && !path.endsWith('/'))
  assert.deepEqual(media.map(path => path.slice(0, path.lastIndexOf('/'))).sort(), [
    'media/albums/Kỷ niệm/images', 'media/books/1-Sách/images', 'media/characters/1-Mèo _ bạn/images',
    'media/chats/1-Mèo _ bạn/images', 'media/music/audio', 'media/stickers/Mongmong', 'media/stickers/_NUL',
    'media/stickers/_Unsorted', 'media/stickers/mongmong-2',
  ].sort())
  assert.ok(zip.file('characters/1-Mèo _ bạn.json'))
  assert.ok(zip.file('chats/2-Mèo _ bạn.json'))
  assert.equal(zip.file('eephone.json'), null)
  const picture = media.find(path => path.startsWith('media/stickers/Mongmong/'))
  assert.deepEqual([...await zip.file(picture).async('uint8array')], [0, 1, 255, 255])
  const decoded = await readBackupZip(zip)
  assert.deepEqual(decoded, { version: 1, revision: 3, partial: false, tables: original })
  const known = Object.keys(original).map(name => ({ name }))
  const restored = readBackup(decoded, known)
  assert.equal(restored.records.get('chats')[0].settings.aiAvatar, image)
  assert.deepEqual(await restored.records.get('musicLibrary')[0].playlist[0].src.arrayBuffer(), await audio.arrayBuffer())
  assert.equal(restored.nextIds.get('readingLibrary'), 8)

  zip.file(picture, new Uint8Array([2, 3, 4, 5]))
  await assert.rejects(readBackupZip(zip), /Damaged backup media/)
  zip.remove(picture)
  await assert.rejects(readBackupZip(zip), /Missing or invalid backup file: media\//)
})

test('ZIP reader accepts legacy backups and rejects missing table data before restore', async () => {
  const { readBackupZip } = await vite.ssrLoadModule('/src/features/backup/read-zip.ts')
  const legacy = { version: 1, partial: true, tables: { chats: { nextId: 1, rows: [{ id: 'old' }] } } }
  const oldZip = new JSZip()
  oldZip.file('eephone.json', JSON.stringify(legacy))
  assert.deepEqual(await readBackupZip(oldZip), legacy)
  const selection = { deviceSettings: { nextId: 1, rows: [] } }
  const zip = createBackupZip(2, selection, true)
  assert.deepEqual(await readBackupZip(zip), { version: 1, revision: 2, partial: true, tables: selection })
  zip.remove('data/settings/deviceSettings.json')
  await assert.rejects(readBackupZip(zip), /Missing or invalid backup file: data\/settings\/deviceSettings.json/)

  const flatZip = new JSZip()
  const hash = '6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d'
  const path = 'media/images/' + hash + '.png'
  flatZip.file(path, new Uint8Array([0]))
  flatZip.file('data/userStickers.json', JSON.stringify({
    nextId: 1, rows: [{ id: 'one', url: { $phoneBackupMedia: 'data-url', path, prefix: 'data:image/png;base64,' } }],
  }))
  flatZip.file('phone-backup.json', JSON.stringify({
    format: 'phone-backup', version: 2, revision: 2, partial: true, tables: { userStickers: 'data/userStickers.json' },
  }))
  assert.equal((await readBackupZip(flatZip)).tables.userStickers.rows[0].url, 'data:image/png;base64,AA==')
})

test('duplicate IDs in a legacy restore roll back without replacing current records', async () => {
  const { LocalDatabase } = await vite.ssrLoadModule('/src/storage/database.ts')
  const db = new LocalDatabase({ revision: 1, tables: { chats: { nextId: 1, rows: [{ id: 'original' }] } } })
  const previous = globalThis.window
  globalThis.window = new EventTarget()
  try {
    const restore = db.chats.restore([{ id: 'double' }, { id: 'double' }])
    const backup = db.waitForPendingWrites()
    await Promise.all([assert.rejects(restore, /already exists/), assert.rejects(backup, /already exists/)])
    await db.waitForPendingWrites()
    assert.deepEqual(await db.chats.toArray(), [{ id: 'original' }])
  } finally {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  }
})

test('deleting a character clears private data and prevents delayed writes from recreating it', async () => {
  const { deleteContactData } = await vite.ssrLoadModule('/src/features/characters/delete-contact-data.ts')
  const { LocalDatabase } = await vite.ssrLoadModule('/src/storage/database.ts')
  const { openAppTab } = await vite.ssrLoadModule('/src/storage/tab.ts')
  const table = (...rows) => ({ nextId: 50, rows })
  const character = { id: 'delete-me', name: 'Xóa', originalName: 'Xoa', settings: {},
    history: [{ content: 'Private' }], chatSessions: [{ id: 'branch', history: [{ content: 'Private branch' }] }] }
  const group = { id: 'group', name: 'Group', isGroup: true, members: [{ id: character.id }, { id: 'other' }],
    history: [{ role: 'assistant', senderName: 'Other', content: 'Keep this' }],
    settings: { linkedMemoryChatIds: [character.id, 'other'], linkedLoreBookIds: ['shared'] } }
  const actor = 'character:' + character.id
  const tables = {
    chats: table(character, group, { id: 'other', name: 'Other', settings: {} }),
    memories: table({ id: 1, chatId: character.id }, { id: 2, chatId: 'other' }),
    callRecords: table({ id: 1, chatId: character.id }, { id: 2, chatId: 'group' }),
    lorebooks: table({ id: 'private', sourceCharacterId: character.id }, { id: 'shared', sourceCharacterId: character.id }),
    favorites: table({ id: 1, chatId: character.id }, { id: 2, content: { characterId: character.id } }, { id: 3, chatId: 'other' }),
    qzonePosts: table({ id: 1, authorId: character.id }, { id: 2, authorId: 'user', likes: ['Xoa', 'Other'],
      comments: [{ commenterName: 'Xoa' }, { commenterName: 'Other' }] }),
    socialProfiles: table({ id: actor }, { id: 'npc:1' }),
    socialPosts: table({ id: 'owned', authorId: actor }, { id: 'user', comments: [{ actorId: actor }, { text: 'Keep this' }] }),
    socialNotifications: table({ id: 'n', actorId: actor }, { id: 'shared', postId: 'owned' }, { id: 'other', postId: 'user' }),
    userStickers: table({ id: 'one', chatIds: [character.id, 'other'] }),
    deviceSettings: table({ id: 'qq-online-reply-rules:' + character.id }, { id: 'avatar-gallery-calls:' + character.id },
      { id: 'bank-read:' + character.id }, { id: 'social-ai-comments', value: { actorId: actor, autoPost: true, ai: true } }),
    bankAccounts: table({ id: character.id }, { id: 'user' }),
    bankTransfers: table({ id: 'charge', orderId: 'own', from: character.id },
      { id: 'keep', from: character.id, to: 'user', cents: 50, note: 'Private note' }),
    marketOrders: table({ id: 'own', buyerId: character.id },
      { id: 'receipt', chatId: character.id, recipient: 'Xóa', gift: { auto: true } }),
  }
  let patch
  let fail = true
  const previousFetch = globalThis.fetch
  const previousWindow = globalThis.window
  globalThis.window = new EventTarget()
  globalThis.fetch = async (url, options) => {
    if (url === '/api/tab') return new Response(new ReadableStream(), { headers: { 'X-EPhone-Tab': 'tests' } })
    patch = JSON.parse(options.body)
    return Response.json(fail ? { error: 'Write failed' } : { revision: 2 }, { status: fail ? 500 : 200 })
  }
  const close = await openAppTab(() => {})
  try {
    const database = new LocalDatabase({ revision: 1, tables })
    await assert.rejects(deleteContactData(database, character.id), /Write failed/)
    assert.deepEqual(await database.chats.get(character.id), character)
    assert.equal(await database.socialProfiles.count(), 2)

    fail = false
    const pendingRemoval = deleteContactData(database, character.id)
    const staleWrite = database.chats.put(character)
    await Promise.all([pendingRemoval, assert.rejects(staleWrite, /Reload/)])
    assert.equal(patch.revision, 1)
    assert.equal(await database.chats.get(character.id), undefined)
    assert.deepEqual(await database.chats.get(group.id), { ...group, members: [{ id: 'other' }],
      settings: { ...group.settings, linkedMemoryChatIds: ['other'] } })
    assert.equal(await database.lorebooks.get('private'), undefined)
    assert.equal((await database.lorebooks.get('shared')).sourceCharacterId, undefined)
    assert.equal(await database.memories.count(), 1)
    assert.equal(await database.callRecords.count(), 1)
    assert.equal(await database.favorites.count(), 1)
    assert.deepEqual((await database.qzonePosts.get(2)).likes, ['Other'])
    assert.deepEqual((await database.qzonePosts.get(2)).comments, [{ commenterName: 'Other' }])
    assert.equal(await database.socialProfiles.get(actor), undefined)
    assert.deepEqual((await database.socialPosts.get('user')).comments, [{ text: 'Keep this' }])
    assert.equal(await database.socialNotifications.count(), 1)
    assert.deepEqual((await database.userStickers.get('one')).chatIds, ['other'])
    assert.equal(database.getPreference('social-ai-comments').autoPost, false)
    assert.equal(await database.bankAccounts.get(character.id), undefined)
    assert.deepEqual(await database.bankTransfers.toArray(), [{ id: 'keep', from: 'deleted-character', to: 'user', cents: 50, note: '' }])
    assert.deepEqual(await database.marketOrders.toArray(), [{ id: 'receipt', recipient: 'Deleted character' }])
  } finally {
    close?.()
    globalThis.fetch = previousFetch
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
  }
})

test('book pagination preserves offsets, word breaks and supplementary characters', async () => {
  const { bookPages } = await vite.ssrLoadModule('/src/features/reading/books.ts')
  const text = '字'.repeat(1799) + '📚' + '字'.repeat(1250) + ' ' + '字'.repeat(1000)
  const pages = bookPages(text)
  assert.deepEqual(pages.map(page => page.start), [0, 1799, 3052])
  for (const page of pages) assert.equal(text.slice(page.start, page.start + page.text.length), page.text)
})

test('calendar reminders stay on the calendar date while QQ shows the character’s local day', async () => {
  const { calendarReplyContext } = await vite.ssrLoadModule('/src/features/calendar/reminders.ts')
  const event = { id: 'party', title: 'Birthday', date: '2032-01-01', aiReminder: 'same-day' }
  const settings = { timeZone: 'Asia/Ho_Chi_Minh', todayOverride: '2032-01-01' }
  const db = { calendarSettings: { get: () => settings }, calendarEvents: { toArray: () => [event] } }
  const now = new Date('2026-11-29T18:00:00Z')
  const custom = await calendarReplyContext(db, true, now)
  assert.match(custom.instructions, /2032-01-01/)
  assert.match(custom.instructions, /Birthday/)
  assert.match(custom.currentTime('America/Los_Angeles'), /31 December 2031 at 10:00/)
  settings.todayOverride = ''
  const actual = await calendarReplyContext(db, true, now)
  assert.match(actual.currentTime('America/Los_Angeles'), /29 November 2026 at 10:00/)
})

test('chat and diary Markdown render literal book titles alongside supported emphasis', async () => {
  const { parseMarkdown } = await vite.ssrLoadModule('/src/legacy/rendering/markup.js')
  assert.equal(parseMarkdown('**Book** <draft> & notes'), '<strong>Book</strong> &lt;draft&gt; &amp; notes')
})

test('image maintenance excludes global wallpapers while counting eligible images', async () => {
  const { calculateTotalSizeRecursive, traverseAndCompress } = await vite.ssrLoadModule('/src/legacy/backup/media.js')
  const image = 'data:image/png;base64,AAAA'
  const record = { wallpaper: image, cphoneWallpaper: image, globalChatBackground: image, appIcons: { chat: image } }
  assert.equal(calculateTotalSizeRecursive({ ...record, cover: image }, 'globalSettings'), image.length)
  const stats = { found: 0 }
  await traverseAndCompress(record, stats, 'globalSettings')
  assert.equal(stats.found, 0)
})
