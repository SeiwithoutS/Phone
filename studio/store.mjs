import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'

const maxImageBytes = 2 * 1024 * 1024
const maxPackBytes = 16 * 1024 * 1024
const maxCatalogBytes = 256 * 1024
export const maxRequestBytes = 24 * 1024 * 1024
const forbiddenName = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i

const types = {
  '.png': 'image/png', '.apng': 'image/apng', '.gif': 'image/gif', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.bmp': 'image/bmp', '.ico': 'image/x-icon',
}

export class StudioError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function reject(message) {
  throw new StudioError(400, message)
}

function validId(id) {
  return typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/.test(id) && id !== 'studio' && !forbiddenName.test(id)
}

function validFile(file) {
  return typeof file === 'string' && file === file.trim() && file.length <= 150 &&
    !/[/\\<>:"|?*\u0000-\u001f]/.test(file) && !forbiddenName.test(file) &&
    file === basename(file) && Object.hasOwn(types, extname(file).toLowerCase())
}

function label(value, limit, fallback) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) reject(fallback)
  return value.trim()
}

function stat(path) {
  return lstat(path).catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
}

async function atomicJSON(path, value, limit = Infinity) {
  const text = JSON.stringify(value, null, 2) + '\n'
  if (Buffer.byteLength(text) > limit) reject('Danh mục sticker vượt giới hạn 256 KiB của EPhone.')
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, text, { flag: 'wx' })
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}

function version(pack) {
  return createHash('sha256').update(JSON.stringify(pack)).digest('hex')
}

function present(pack) {
  const draft = pack.files.length === 0
  return {
    id: pack.id, name: pack.name, color: pack.color ?? '#9ca9dc', version: version(pack), draft,
    cover: draft ? pack.cover ?? null : pack.cover ? { file: pack.cover } : null,
    stickers: pack.files.map((file, index) => ({
      file, name: pack.names?.[index] ?? file.slice(0, -extname(file).length).trim(),
    })),
  }
}

function imageBytes(asset) {
  const match = typeof asset.data === 'string' && asset.data.match(/^data:(image\/[a-z-]+);base64,([a-z0-9+/]+={0,2})$/i)
  const type = types[extname(asset.file).toLowerCase()]
  const mime = match?.[1]?.toLowerCase().replace(/^image\/(jpg|jfif)$/, 'image/jpeg')
  if (!match || type !== mime || match[2].length % 4 !== 0) reject('Ảnh tải lên không đúng định dạng.')
  const bytes = Buffer.from(match[2], 'base64')
  if (!bytes.length || bytes.length > maxImageBytes) reject('Mỗi ảnh cần có dung lượng tối đa 2 MiB.')
  return bytes
}

export function openStudio(root) {
  const catalogPath = join(root, 'catalog.json')
  const draftPath = join(root, 'studio', '.drafts.json')
  const lockPath = join(root, 'studio', '.save-lock.tmp')
  let queue = Promise.resolve()

  async function read() {
    const catalog = JSON.parse(await readFile(catalogPath, 'utf8'))
    if (!Array.isArray(catalog.packs) || catalog.packs.some(pack => !validId(pack?.id) ||
      typeof pack.name !== 'string' || !Array.isArray(pack.files) || !pack.files.length ||
      !pack.files.every(validFile) || (pack.cover !== undefined && !validFile(pack.cover))) ||
      new Set(catalog.packs.map(pack => pack.id)).size !== catalog.packs.length) reject('catalog.json có bộ sticker không hợp lệ.')
    const drafts = await readFile(draftPath, 'utf8').then(JSON.parse).catch(error => {
      if (error.code === 'ENOENT') return []
      throw error
    })
    return { catalog, drafts: drafts.filter(item => !catalog.packs.some(pack => pack.id === item.id)) }
  }

  async function media(id, file) {
    if (!validId(id) || !validFile(file)) throw new StudioError(404, 'Không tìm thấy ảnh.')
    const directory = join(root, id)
    const path = join(directory, file)
    if (!(await stat(directory))?.isDirectory() || !(await stat(path))?.isFile()) {
      throw new StudioError(404, 'Không tìm thấy ảnh.')
    }
    return { path, type: types[extname(file).toLowerCase()] }
  }

  async function put(id, body) {
    if (!validId(id)) reject('Mã thư mục chỉ dùng chữ thường, số và dấu gạch ngang.')
    if (!body || !Array.isArray(body.stickers) || body.stickers.length > 100) reject('Mỗi bộ có tối đa 100 sticker.')
    const name = label(body.name, 60, 'Nhập tên bộ từ 1 đến 60 ký tự.')
    if (!/^#[0-9a-f]{6}$/i.test(body.color)) reject('Màu thư mục không hợp lệ.')
    const { catalog, drafts } = await read()
    const index = catalog.packs.findIndex(pack => pack.id === id)
    const current = catalog.packs[index] ?? drafts.find(pack => pack.id === id)
    if (current ? body.version !== version(current) : body.version !== null) {
      throw new StudioError(409, 'Bộ sticker đã thay đổi trên đĩa. Tải lại trang trước khi lưu tiếp.')
    }
    const directory = join(root, id)
    const directoryInfo = await stat(directory)
    if (directoryInfo && (!directoryInfo.isDirectory() || !current)) reject('Mã thư mục này đã được dùng trên đĩa.')
    const draft = body.stickers.length === 0
    if (draft && index >= 0) reject('Giữ ít nhất một ảnh để bộ vẫn có thể cài trong EPhone.')

    const known = new Set(current?.files ?? [])
    if (index >= 0 && current.cover) known.add(current.cover)
    let size = 0
    const assets = new Map()
    async function collect(asset) {
      if (!asset || !validFile(asset.file)) reject('Tên tệp ảnh không hợp lệ.')
      if (assets.has(asset.file)) reject('Một tệp được dùng nhiều lần trong bộ.')
      const pendingCover = current?.files.length === 0 && current.cover?.file === asset.file ? current.cover.data : undefined
      const uploaded = asset.data ?? pendingCover
      let bytes
      if (uploaded !== undefined) {
        if (known.has(asset.file)) reject('Chọn một tệp mới khi thay ảnh.')
        bytes = imageBytes({ ...asset, data: uploaded })
        size += bytes.length
      } else {
        if (!known.has(asset.file)) reject('Ảnh này không thuộc bộ sticker.')
        const info = await stat((await media(id, asset.file)).path)
        if (!info || !info.size || info.size > maxImageBytes) reject('Ảnh hiện có vượt giới hạn 2 MiB hoặc không đọc được.')
        size += info.size
      }
      if (size > maxPackBytes) reject('Tổng dung lượng của bộ, gồm cả bìa, tối đa 16 MiB.')
      assets.set(asset.file, bytes)
      return asset.file
    }

    const files = []
    const names = []
    for (const item of body.stickers) {
      names.push(label(item?.name, 150, 'Nhập tên sticker từ 1 đến 150 ký tự.'))
      files.push(await collect(item))
    }
    let cover
    if (body.cover) {
      if (body.cover.file && files.includes(body.cover.file) && body.cover.data === undefined) cover = body.cover.file
      else cover = await collect(body.cover)
    }
    const pack = { ...current, id, name, color: body.color, files, names,
      cover: draft && cover ? { file: cover, data: body.cover.data ?? current?.cover?.data } : cover,
    }
    const remainingDrafts = drafts.filter(item => item.id !== id)
    if (draft) {
      await atomicJSON(draftPath, [...remainingDrafts, pack])
      return present(pack)
    }

    const created = []
    if (!directoryInfo) await mkdir(directory)
    try {
      for (const [file, bytes] of assets) {
        if (!bytes) continue
        const path = join(directory, file)
        await writeFile(path, bytes, { flag: 'wx' })
        created.push(path)
      }
      if (index >= 0) catalog.packs[index] = pack
      else catalog.packs.push(pack)
      await atomicJSON(catalogPath, catalog, maxCatalogBytes)
    } catch (error) {
      await Promise.allSettled(created.map(path => rm(path, { force: true })))
      if (!directoryInfo) await rmdir(directory).catch(() => {})
      throw error
    }

    // Only clean assets owned by the previous catalog entry, after the new catalog is in place.
    const obsolete = [...known].filter(file => !assets.has(file))
    const cleanup = await Promise.allSettled([
      ...obsolete.map(file => rm(join(directory, file), { force: true })),
      ...(current?.files.length === 0 ? [atomicJSON(draftPath, remainingDrafts)] : []),
    ])
    return { ...present(pack), ...(cleanup.some(result => result.status === 'rejected') &&
      { warning: 'Đã lưu, nhưng còn tệp cũ. Kiểm tra git status trước khi commit.' }) }
  }

  return {
    async list() {
      await queue
      const { catalog, drafts } = await read()
      return [...catalog.packs, ...drafts].map(present)
    },
    save(id, body) {
      const result = queue.then(async () => {
        try {
          await mkdir(lockPath)
        } catch (error) {
          if (error.code !== 'EEXIST') throw error
          throw new StudioError(503, 'Studio khác đang lưu. Thử lưu lại. Nếu vừa tắt đột ngột, dừng tất cả Studio rồi xóa thư mục trống studio/.save-lock.tmp.')
        }
        try { return await put(id, body) }
        finally { await rmdir(lockPath) }
      })
      queue = result.catch(() => {})
      return result
    },
    media,
  }
}
