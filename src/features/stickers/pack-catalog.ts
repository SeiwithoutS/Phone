const stickerPackOwner = 'SeiwithoutS'
const stickerPackRepository = 'Phone'
const stickerPackBranch = 'stickers'
const githubFiles = `https://raw.githubusercontent.com/${stickerPackOwner}/${stickerPackRepository}/${stickerPackBranch}/`
export const stickerPackSource = `https://github.com/${stickerPackOwner}/${stickerPackRepository}/tree/${stickerPackBranch}`
export const maxStickerPackBytes = 16 * 1024 * 1024
const maxStickerImageBytes = 2 * 1024 * 1024
const maxStickerCatalogBytes = 256 * 1024
const maxStickerPackImages = 100

const imageTypes: Record<string, string> = {
  png: 'image/png', apng: 'image/apng', gif: 'image/gif',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon',
}

export type StickerPack = { id: string; name: string; files: string[]; names?: string[]; color?: string; cover?: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isImageFile(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 150 || value !== value.trim() || /[/\\\u0000-\u001f]/.test(value)) return false
  const extension = value.match(/^.+\.([a-z]+)$/i)?.[1]?.toLowerCase()
  return extension !== undefined && Object.hasOwn(imageTypes, extension)
}

export function parseStickerCatalog(value: unknown): StickerPack[] {
  const invalid = () => new Error('The GitHub sticker catalog has an invalid format.')
  if (!isRecord(value) || !Array.isArray(value.packs)) throw invalid()
  const usedIds = new Set<string>()

  return value.packs.map((pack: unknown) => {
    if (!isRecord(pack)) throw invalid()
    const { id, name, files, names, cover, color } = pack
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,59}$/.test(id) || usedIds.has(id) ||
      typeof name !== 'string' || !name.trim() || name.trim().length > 60 ||
      !Array.isArray(files) || !files.length || files.length > maxStickerPackImages || !files.every(isImageFile) ||
      new Set(files.map(file => file.toLowerCase())).size !== files.length ||
      (names !== undefined && (!Array.isArray(names) || names.length !== files.length ||
        !names.every(name => typeof name === 'string' && name.trim() && name.length <= 150))) ||
      (cover !== undefined && !isImageFile(cover)) ||
      (color !== undefined && (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)))) throw invalid()
    usedIds.add(id)
    return { id, name: name.trim(), files, cover, color, ...(names === undefined ? {} : { names }) }
  })
}

async function download(path: string, limit: number, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(20_000)
  const response = await fetch(githubFiles + path, {
    cache: 'no-cache', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  }).catch(() => { throw new Error('Could not reach GitHub. Check your connection and try again.') })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error(response.status === 404 ? 'A file in the GitHub sticker catalog is missing.' : 'GitHub could not provide the sticker files.')
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > limit) throw new Error('This GitHub sticker download is too large.')
      chunks.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  return chunks
}

export async function loadStickerCatalog(signal: AbortSignal) {
  const chunks = await download('catalog.json', maxStickerCatalogBytes, signal)
  return parseStickerCatalog(JSON.parse(await new Blob(chunks).text()))
}

export async function downloadPackImage(packId: string, file: string, remaining: number) {
  const type = imageTypes[file.slice(file.lastIndexOf('.') + 1).toLowerCase()]
  const chunks = await download(encodeURIComponent(packId) + '/' + encodeURIComponent(file), Math.min(maxStickerImageBytes, remaining))
  return new File(chunks, file, { type })
}
