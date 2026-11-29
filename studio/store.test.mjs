import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { openStudio } from './store.mjs'

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAK7+l9kAAAAASUVORK5CYII='
const image = file => ({ file, data: 'data:image/png;base64,' + png })

test('drafts promote to installable packs and update only their own catalog assets', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sticker-studio-'))
  try {
    await mkdir(join(root, 'studio'))
    const catalogPath = join(root, 'catalog.json')
    const catalog = () => readFile(catalogPath, 'utf8').then(JSON.parse)
    await writeFile(catalogPath, '{"packs":[]}')
    const store = openStudio(root)
    const initial = await store.save('meo', { version: null, name: 'Mèo', color: '#9999ff', stickers: [], cover: image('cover.png') })
    assert.ok(initial.draft)
    assert.deepEqual(await catalog(), { packs: [] })
    assert.deepEqual(await openStudio(root).list(), [initial])
    assert.ok(!(await readdir(root)).includes('meo'))

    const stickers = [{ ...image('meo.png'), name: 'Mèo / chào 😺' }, { ...image('buon.png'), name: 'Buồn' }]
    await assert.rejects(store.save('meo', { ...initial, stickers: [{ ...stickers[0], file: '../outside.png' }] }), /Tên tệp/)
    const saved = await store.save('meo', { ...initial, stickers })
    assert.ok(!saved.draft)
    assert.deepEqual((await catalog()).packs[0].files, ['meo.png', 'buon.png'])
    assert.deepEqual((await catalog()).packs[0].names, ['Mèo / chào 😺', 'Buồn'])
    for (const file of ['meo.png', 'buon.png', 'cover.png']) {
      assert.equal(await readFile((await store.media('meo', file)).path, 'base64'), png)
    }
    assert.deepEqual(await openStudio(root).list(), [saved])
    await assert.rejects(store.save('meo', { ...initial, stickers }), error => error.status === 409)
    await writeFile(join(root, 'meo', 'unlisted.png'), 'unrelated')
    await store.save('meo', { ...saved, name: 'Mèo nhỏ', stickers: [{ file: 'meo.png', name: 'Xin chào' }], cover: null })
    const updated = (await catalog()).packs[0]
    assert.deepEqual(updated.names, ['Xin chào'])
    assert.equal(updated.name, 'Mèo nhỏ')
    assert.equal(updated.cover, undefined)
    assert.deepEqual((await readdir(join(root, 'meo'))).sort(), ['meo.png', 'unlisted.png'])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
test('independent Studio instances cannot overwrite a concurrent catalog edit', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sticker-writers-'))
  try {
    await mkdir(join(root, 'studio'))
    await writeFile(join(root, 'catalog.json'), '{"packs":[]}')
    const stores = [openStudio(root), openStudio(root)]
    const ids = ['first', 'second']
    const input = { name: 'Example', color: '#9999ff', version: null,
      stickers: [{ ...image('one.png'), name: 'One' }] }
    const writes = await Promise.allSettled(stores.map((store, i) => store.save(ids[i], input)))
    for (const [i, write] of writes.entries()) {
      if (write.status === 'rejected') {
        assert.equal(write.reason.status, 503)
        await stores[i].save(ids[i], input)
      }
    }
    assert.deepEqual((await stores[0].list()).map(pack => pack.id).sort(), ids)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
