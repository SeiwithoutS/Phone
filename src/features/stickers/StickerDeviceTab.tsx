import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon, IconButton } from '../../components/icons'
import { categoryKey, readStickerFile } from './library'
import type { StickerCategory, StickerCategoryId, StickerInput } from './library'
import { StickerImage } from './StickerImage'
import { CreateFolderToImport, StickerFolderSelect } from './StickerFolders'

type PendingSticker = StickerInput & { id: string; filename: string }

export function StickerDeviceTab({ active, categories, defaultCategory, loaded, busy, notice, onCreate, onSave }: {
  active: boolean
  categories: StickerCategory[]
  defaultCategory?: StickerCategoryId
  loaded: boolean
  busy: boolean
  notice: ReactNode
  onCreate: () => void
  onSave: (stickers: StickerInput[], categoryId: StickerCategoryId) => Promise<boolean>
}) {
  const picker = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<PendingSticker[]>([])
  const [categoryValue, setCategoryValue] = useState<StickerCategoryId>()
  const [reading, setReading] = useState(false)
  const [feedback, setFeedback] = useState('')
  const category = categories.find(item => categoryKey(item.id) === categoryKey(categoryValue ?? defaultCategory))
  const disabled = busy || reading

  async function addFiles(files: File[]) {
    if (disabled || !category || !files.length) return
    setCategoryValue(category.id)
    setReading(true)
    setFeedback('')
    const next: PendingSticker[] = []
    for (const file of files) {
      try {
        const sticker = await readStickerFile(file)
        next.push({ ...sticker, id: crypto.randomUUID(), filename: file.name })
      } catch {
        // Keep valid files available for review even when an image in the batch cannot be read.
      }
    }
    setPending(current => [...current, ...next])
    if (next.length !== files.length) {
      const skipped = files.length - next.length
      setFeedback(`Skipped ${skipped} unsupported or unreadable ${skipped === 1 ? 'image' : 'images'}.`)
    }
    setReading(false)
  }

  async function save() {
    const entries = pending.map(({ name, url }) => ({ name: name.trim(), url }))
    if (disabled || !category || !entries.length || entries.some(sticker => !sticker.name)) return
    if (await onSave(entries, category.id)) {
      setPending([])
      setCategoryValue(undefined)
      setFeedback('')
    }
  }

  return <div id="sticker-device-panel" className="phone-app-scroll phone-app-stack sticker-tab-panel"
    role="tabpanel" aria-labelledby="sticker-device-tab" hidden={!active}>
    {notice}
    {loaded && !categories.length && <CreateFolderToImport onCreate={onCreate} busy={busy} />}
    {categories.length > 0 && <>
    <div className="sticker-upload-actions">
      <StickerFolderSelect categories={categories} value={category?.id} disabled={disabled} onChange={setCategoryValue} />
      <button type="button" className="phone-app-button" disabled={disabled || !category} onClick={() => picker.current?.click()}>
        <Icon name="upload" />{pending.length ? 'Add more images' : 'Choose images'}
      </button>
    </div>
    <input type="file" accept="image/*" multiple hidden ref={picker} onChange={event => {
      const files = Array.from(event.currentTarget.files ?? [])
      event.currentTarget.value = ''
      void addFiles(files)
    }} />
    {reading && <p className="phone-app-muted" role="status">Reading images…</p>}
    {feedback && <p className="phone-app-error" role="alert">{feedback}</p>}
    {pending.length ? <form className="phone-app-stack" onSubmit={event => {
      event.preventDefault()
      void save()
    }}>
      <div className="sticker-library-grid">
        {pending.map(sticker => <div className="sticker-upload-card" key={sticker.id}>
          <StickerImage sticker={sticker} />
          <IconButton icon="close" className="sticker-upload-remove" label={`Remove ${sticker.filename} from import`} disabled={disabled}
            onClick={() => setPending(current => current.filter(item => item.id !== sticker.id))} />
          <label>Name<input value={sticker.name} required disabled={disabled} aria-label={`Name for ${sticker.filename}`}
            onChange={event => {
              const name = event.currentTarget.value
              setPending(current => current.map(item => item.id === sticker.id ? { ...item, name } : item))
            }} /></label>
        </div>)}
      </div>
      <div className="phone-app-actions">
        <button type="submit" className="phone-app-button" disabled={disabled || !category || pending.some(sticker => !sticker.name.trim())}>
          <Icon name="check" />Save stickers ({pending.length})
        </button>
      </div>
    </form> : !reading && category && <p className="phone-app-muted">Choose one or more images from your device.</p>}
    </>}
  </div>
}
