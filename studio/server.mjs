import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { maxRequestBytes, openStudio, StudioError } from './store.mjs'

const store = openStudio(fileURLToPath(new URL('../', import.meta.url)))
const port = Number(process.env.STICKER_STUDIO_PORT ?? 8021)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('STICKER_STUDIO_PORT phải từ 1 đến 65535.')

const pages = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/studio.css', ['studio.css', 'text/css; charset=utf-8']],
  ['/studio.js', ['studio.js', 'text/javascript; charset=utf-8']],
])

const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
}

function json(response, status, body) {
  response.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(body))
}

async function readJSON(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') throw new StudioError(415, 'Yêu cầu phải gửi dữ liệu JSON.')
  const chunks = []
  let length = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length
    if (length > maxRequestBytes) {
      request.resume()
      throw new StudioError(413, 'Dữ liệu tải lên quá lớn.')
    }
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw new StudioError(400, 'Dữ liệu JSON không hợp lệ.') }
}

const server = createServer(async (request, response) => {
  try {
    const host = request.headers.host
    const fetchSite = request.headers['sec-fetch-site']
    if (![ `127.0.0.1:${port}`, `localhost:${port}` ].includes(host) ||
      (request.headers.origin && request.headers.origin !== 'http://' + host) ||
      (fetchSite && !['none', 'same-origin'].includes(fetchSite))) throw new StudioError(403, 'Chỉ mở Sticker Studio trên thiết bị này.')

    const path = new URL(request.url, 'http://' + host).pathname
    const pack = path.match(/^\/api\/packs\/([a-z0-9-]+)$/)
    const image = path.match(/^\/media\/([a-z0-9-]+)\/([^/]+)$/)
    const page = pages.get(path)
    if (request.method === 'GET' && path === '/api/packs') return json(response, 200, await store.list())
    if (request.method === 'PUT' && pack) return json(response, 200, await store.save(pack[1], await readJSON(request)))
    if (request.method === 'GET' && page) {
      const content = await readFile(new URL(page[0], import.meta.url))
      response.writeHead(200, { ...headers, 'Content-Type': page[1] })
      return response.end(content)
    }
    if (request.method === 'GET' && image) {
      const { path, type } = await store.media(image[1], decodeURIComponent(image[2]))
      response.writeHead(200, { ...headers, 'Content-Type': type })
      return createReadStream(path).on('error', () => response.destroy()).pipe(response)
    }
    throw new StudioError(404, 'Không tìm thấy trang.')
  } catch (error) {
    if (error instanceof StudioError) return json(response, error.status, { error: error.message })
    console.error(error)
    json(response, 500, { error: 'Không đọc hoặc lưu được dữ liệu. Kiểm tra catalog.json và terminal.' })
  }
})

server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Cổng ${port} đang được dùng. Nếu Sticker Studio đã mở, truy cập http://127.0.0.1:${port}.`)
  } else console.error(`Không thể mở Sticker Studio: ${error.message}`)
  process.exitCode = 1
})

server.listen(port, '127.0.0.1', () => console.info(`Sticker Studio đang chạy tại http://127.0.0.1:${port}`))
