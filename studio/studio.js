const el = id => document.getElementById(id)
const imageTypes = {
  png: 'image/png', apng: 'image/apng', gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon',
}
let packs = []
let current
let dirty = false
let saving
let timer
let importing = false

function describe(message, failed = false) {
  el('status').textContent = message
  el('status').classList.toggle('error', failed)
  el('retry').hidden = !failed || !dirty
}

function imageUrl(id, asset) {
  return asset.data ?? `/media/${encodeURIComponent(id)}/${encodeURIComponent(asset.file)}`
}

async function exchange(path, fields) {
  const response = await fetch(path, fields && {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

function renderPacks() {
  const list = el('pack-list')
  list.replaceChildren()
  for (const pack of [...packs].sort((a, b) => a.name.localeCompare(b.name, 'vi'))) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'pack-card'
    button.setAttribute('aria-pressed', String(current?.id === pack.id))
    const icon = document.createElement('span')
    icon.className = 'folder-art mini'
    icon.style.backgroundColor = pack.color
    if (pack.cover) {
      const image = document.createElement('img')
      image.src = imageUrl(pack.id, pack.cover)
      image.alt = ''
      icon.append(image)
    }
    const title = document.createElement('span')
    title.textContent = pack.name
    const count = document.createElement('small')
    count.textContent = pack.draft ? 'Bản nháp' : `${pack.stickers.length} sticker`
    title.append(count)
    button.append(icon, title)
    button.addEventListener('click', async () => {
      if (current?.id === pack.id || !await finishPending()) return
      openPack(packs.find(item => item.id === pack.id))
    })
    list.append(button)
  }
}

function renderCover() {
  el('folder-preview').style.backgroundColor = current.color
  const cover = el('cover-preview')
  cover.hidden = !current.cover
  if (current.cover) cover.src = imageUrl(current.id, current.cover)
  else cover.removeAttribute('src')
  el('remove-cover').hidden = !current.cover
}

function renderGrid() {
  const grid = el('sticker-grid')
  grid.replaceChildren()
  el('stickers-heading').textContent = `Sticker (${current.stickers.length})`
  for (const sticker of current.stickers) {
    const card = document.createElement('article')
    card.className = 'sticker-card'
    const image = document.createElement('img')
    image.src = imageUrl(current.id, sticker)
    image.alt = ''
    image.loading = 'lazy'
    const label = document.createElement('label')
    label.textContent = 'Tên sticker'
    const input = document.createElement('input')
    input.value = sticker.name
    input.maxLength = 150
    input.required = true
    input.addEventListener('input', () => {
      sticker.name = input.value
      changed()
    })
    label.append(input)
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.textContent = '×'
    remove.className = 'remove'
    remove.setAttribute('aria-label', 'Gỡ ' + sticker.name)
    remove.disabled = current.stickers.length === 1
    remove.addEventListener('click', () => {
      if (!confirm(`Gỡ “${sticker.name}” khỏi bộ này?`)) return
      current.stickers = current.stickers.filter(item => item !== sticker)
      renderGrid()
      changed()
    })
    card.append(image, label, remove)
    grid.append(card)
  }
}

function openPack(pack) {
  current = pack && structuredClone(pack)
  dirty = false
  el('empty').hidden = Boolean(current)
  el('editor').hidden = !current
  renderPacks()
  if (!current) {
    describe('Danh mục đã mở.')
    return
  }
  el('pack-name').value = current.name
  el('pack-color').value = current.color
  el('pack-path').textContent = `${current.id}/`
  renderCover()
  renderGrid()
  describe(current.draft ? 'Đã lưu bản nháp. Bộ sẽ có trong danh mục sau khi bạn thêm ảnh.' : 'Đã lưu vào thư mục và catalog.json.')
}

function changed() {
  dirty = true
  describe('Đang chờ tự lưu…')
  clearTimeout(timer)
  timer = setTimeout(() => { void persist() }, 350)
}

async function persist() {
  if (saving) return saving
  if (!dirty || !current) return true
  if (!current.name.trim() || current.stickers.some(item => !item.name.trim())) {
    describe('Điền tên bộ và tên cho từng sticker để tiếp tục lưu.', true)
    return false
  }
  const sent = structuredClone(current)
  dirty = false
  describe('Đang lưu vào đĩa…')
  saving = (async () => {
    try {
      const saved = await exchange('/api/packs/' + sent.id, sent)
      current.version = saved.version
      current.draft = saved.draft
      const recorded = new Set(saved.stickers.map(item => item.file))
      for (const sticker of current.stickers) if (recorded.has(sticker.file)) delete sticker.data
      if (!saved.draft && current.cover?.file === saved.cover?.file && current.cover) delete current.cover.data
      packs = packs.map(pack => pack.id === saved.id ? saved : pack)
      renderPacks()
      describe(saved.warning || (saved.draft ? 'Đã lưu bản nháp.' : 'Đã lưu vào thư mục và catalog.json.'))
      if (dirty) changed()
      return true
    } catch (error) {
      dirty = true
      describe(error.message, true)
      return false
    } finally {
      saving = undefined
    }
  })()
  return saving
}

async function finishPending() {
  if (importing) return false
  clearTimeout(timer)
  while (dirty || saving) {
    if (!await persist()) return false
  }
  return true
}

function slug(name) {
  return name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '') || 'sticker-pack'
}

async function readImage(file, prefix) {
  if (!file.size || file.size > 2 * 1024 * 1024) throw new Error('Dung lượng mỗi ảnh tối đa 2 MiB.')
  const originalExtension = file.name.split('.').at(-1).toLowerCase()
  const extension = Object.hasOwn(imageTypes, originalExtension) ? originalExtension
    : Object.keys(imageTypes).find(item => imageTypes[item] === file.type)
  if (!extension) throw new Error('Định dạng ảnh không hỗ trợ.')
  const imageFile = new Blob([file], { type: imageTypes[extension] })
  const preview = URL.createObjectURL(imageFile)
  try {
    const image = new Image()
    image.src = preview
    await image.decode()
  } catch {
    throw new Error('Không đọc được ảnh.')
  } finally { URL.revokeObjectURL(preview) }
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Không đọc được tệp.'))
    reader.readAsDataURL(imageFile)
  })
  return { file: `${prefix}-${crypto.randomUUID()}.${extension}`, data }
}

async function addImages(files, cover = false) {
  if (!current || importing || !files.length) return
  const room = 100 - current.stickers.length
  if (!cover && files.length > room) {
    describe(`Có thể thêm tối đa ${room} ảnh vào bộ này.`, true)
    return
  }
  if (files.reduce((size, file) => size + file.size, 0) > 16 * 1024 * 1024) {
    describe('Mỗi bộ có tối đa 16 MiB ảnh.', true)
    return
  }
  importing = true
  describe('Đang đọc ảnh…')
  const issues = []
  for (const file of files) {
    try {
      const asset = await readImage(file, cover ? 'cover' : 'sticker')
      if (cover) current.cover = asset
      else current.stickers.push({ ...asset, name: (file.name.replace(/\.[^.]+$/, '').trim() || 'Sticker').slice(0, 150) })
      dirty = true
    } catch (error) {
      issues.push(file.name + ' · ' + error.message)
    }
  }
  importing = false
  renderCover()
  renderGrid()
  const saved = await finishPending()
  if (saved && issues.length) describe(`Bỏ qua ${issues.length} ảnh. ${issues[0]}`, true)
}

el('pack-name').addEventListener('input', event => { current.name = event.target.value; changed() })
el('pack-color').addEventListener('input', event => { current.color = event.target.value; renderCover(); changed() })
el('retry').addEventListener('click', () => { void finishPending() })
el('remove-cover').addEventListener('click', () => { current.cover = null; renderCover(); changed() })
for (const [id, cover] of [['sticker-files', false], ['cover-file', true]]) {
  el(id).addEventListener('change', event => {
    const files = [...event.target.files]
    event.target.value = ''
    void addImages(files, cover)
  })
}
el('drop-zone').addEventListener('dragover', event => { event.preventDefault(); event.currentTarget.classList.add('dragging') })
el('drop-zone').addEventListener('dragleave', event => { event.currentTarget.classList.remove('dragging') })
el('drop-zone').addEventListener('drop', event => {
  event.preventDefault()
  event.currentTarget.classList.remove('dragging')
  void addImages([...event.dataTransfer.files])
})

el('new-pack').addEventListener('click', async () => {
  if (!await finishPending()) return
  el('create-form').reset()
  el('create-error').hidden = true
  el('create-pack').showModal()
})
el('cancel-create').addEventListener('click', () => el('create-pack').close())
el('new-name').addEventListener('input', event => { el('new-id').value = slug(event.target.value) })
el('create-form').addEventListener('submit', async event => {
  event.preventDefault()
  const submit = event.currentTarget.querySelector('button[type=submit]')
  if (submit.disabled) return
  submit.disabled = true
  el('cancel-create').disabled = true
  try {
    const pack = await exchange('/api/packs/' + el('new-id').value, {
      version: null, name: el('new-name').value, color: '#9ca9dc', stickers: [], cover: null,
    })
    packs.push(pack)
    el('create-pack').close()
    openPack(pack)
  } catch (error) {
    el('create-error').textContent = error.message
    el('create-error').hidden = false
  } finally {
    submit.disabled = false
    el('cancel-create').disabled = false
  }
})
window.addEventListener('beforeunload', event => {
  if (!dirty && !saving && !importing) return
  event.preventDefault()
  event.returnValue = ''
})

try {
  packs = await exchange('/api/packs')
  openPack(packs[0])
} catch (error) {
  describe(error.message, true)
}
