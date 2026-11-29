import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

// Load the browser modules with the same TypeScript resolution as the app.
const vite = await createServer({ configFile: false, appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false }, optimizeDeps: { noDiscovery: true } })
after(() => vite.close())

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
