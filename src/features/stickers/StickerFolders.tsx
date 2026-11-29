import { useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Icon, IconButton } from '../../components/icons'
import type { ChatContact } from '../chat/model'
import { categoryKey, readStickerFile, stickerFolderColor, stickerFolderCover } from './library'
import type { StickerCategory, StickerCategoryId, StickerFolder } from './library'

function FolderArt({ folder }: { folder: { color?: string; cover?: string } }) {
  const cover = stickerFolderCover(folder.cover)
  return <span className="sticker-folder-art" aria-hidden="true"
    style={{ '--folder-color': stickerFolderColor(folder.color) } as CSSProperties}>
    <span className="sticker-folder-front">
      {cover && <img src={cover} alt="" onError={event => { event.currentTarget.hidden = true }} />}
    </span>
  </span>
}

export function StickerFolders({ categories, busy, empty, onOpen, onEdit, onCreate, onBrowsePacks }: {
  categories: StickerCategory[]
  busy: boolean
  empty: string
  onOpen: (category: StickerCategory) => void
  onEdit: (category: StickerCategory) => void
  onCreate: () => void
  onBrowsePacks: () => void
}) {
  return <section className="sticker-folders" aria-labelledby="sticker-folders-heading">
    <div className="sticker-folders-header">
      <h2 id="sticker-folders-heading">Folders</h2>
      <div className="phone-app-actions">
        <button type="button" className="phone-app-button" disabled={busy} onClick={onBrowsePacks}><Icon name="import" />Sticker packs</button>
        <button type="button" className="phone-app-button" disabled={busy} onClick={onCreate}><Icon name="plus" />New folder</button>
      </div>
    </div>
    {categories.length ? <div className="sticker-folders-grid">
      {categories.map(category => <div className="sticker-folder-card" key={category.id}>
        <button type="button" className="sticker-folder-open" aria-label={`Open folder ${category.name}`}
          disabled={busy} onClick={() => onOpen(category)}>
          <FolderArt folder={category} />
        </button>
        <div className="sticker-folder-caption">
          <span className="sticker-folder-name">{category.name}</span>
          <IconButton icon="edit" className="sticker-folder-edit" label={`Edit folder ${category.name}`}
            disabled={busy} onClick={() => onEdit(category)} />
        </div>
      </div>)}
    </div> : <p className="phone-app-muted">{empty}</p>}
  </section>
}

export function StickerFolderSelect({ categories, value, disabled, onChange, label = 'Folder' }: {
  categories: StickerCategory[]; value?: StickerCategoryId; disabled: boolean; label?: string
  onChange: (id: StickerCategoryId | undefined) => void
}) {
  return <label>{label}
    <select required value={categoryKey(value)} disabled={disabled} onChange={event => {
      const key = event.currentTarget.value
      onChange(categories.find(category => categoryKey(category.id) === key)?.id)
    }}>
      <option value="" disabled>Choose a folder</option>
      {categories.map(category => <option key={category.id} value={categoryKey(category.id)}>{category.name}</option>)}
    </select>
  </label>
}

export function CreateFolderToImport({ onCreate, busy }: { onCreate: () => void; busy: boolean }) {
  return <>
    <p className="phone-app-muted">Create a folder before adding stickers.</p>
    <div className="phone-app-actions"><button type="button" className="phone-app-button" disabled={busy} onClick={onCreate}>New folder</button></div>
  </>
}

export function StickerFolderChats({ chats, id, name, busy }: {
  chats: ChatContact[]
  id: StickerCategoryId
  name: string
  busy: boolean
}) {
  return <fieldset className="sticker-chat-links" aria-label={`Assign ${name} to chats`} disabled={busy}>
    {chats.map(chat => <label className="phone-app-check" key={chat.id}>
      <input type="checkbox" name="linked-chat" value={chat.id}
        defaultChecked={chat.settings.stickerCategoryIds?.some(value => categoryKey(value) === categoryKey(id))} />
      {chat.name}
    </label>)}
    {!chats.length && <p className="phone-app-muted">No characters or groups yet.</p>}
  </fieldset>
}

export function StickerFolderEditor({ category, destinations, hasStickers, busy, notice, onSave, onDelete }: {
  category: StickerCategory | null
  destinations: StickerCategory[]
  hasStickers: boolean
  busy: boolean
  notice: ReactNode
  onSave: (folder: StickerFolder) => void
  onDelete: (category: StickerCategory, destination?: StickerCategoryId) => void
}) {
  const [draft, setDraft] = useState<StickerFolder>({
    name: category?.name ?? '',
    color: stickerFolderColor(category?.color),
    cover: stickerFolderCover(category?.cover),
  })
  const [reading, setReading] = useState(false)
  const [imageError, setImageError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [destination, setDestination] = useState<StickerCategoryId>()
  const picker = useRef<HTMLInputElement>(null)
  const disabled = busy || reading

  async function chooseCover(file: File) {
    setImageError('')
    setReading(true)
    try {
      const { url } = await readStickerFile(file)
      setDraft(current => ({ ...current, cover: url }))
    } catch {
      setImageError('Could not open that image. Choose a supported image file.')
    } finally {
      setReading(false)
    }
  }

  return <form id="sticker-folder-form" className="phone-app-scroll phone-app-stack" onSubmit={event => {
    event.preventDefault()
    const name = draft.name.trim()
    if (!name || disabled) return
    onSave({ ...draft, name })
  }}>
    <label>Folder name
      <input required maxLength={60} value={draft.name} disabled={busy}
        onChange={event => setDraft({ ...draft, name: event.currentTarget.value })} />
    </label>
    <div className="sticker-folder-preview">
      <FolderArt folder={draft} />
      <div className="phone-app-stack">
        <label>Folder color
          <input type="color" value={draft.color} disabled={busy}
            onChange={event => setDraft({ ...draft, color: event.currentTarget.value })} />
        </label>
        <input ref={picker} type="file" hidden accept="image/*" onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void chooseCover(file)
        }} />
        <div className="phone-app-actions">
          <button type="button" className="phone-app-button" disabled={disabled} onClick={() => picker.current?.click()}>
            {reading ? 'Reading image…' : draft.cover ? 'Change cover' : 'Upload cover'}
          </button>
          {draft.cover && <button type="button" className="phone-app-button" disabled={disabled}
            onClick={() => { setDraft({ ...draft, cover: '' }); setImageError('') }}>Remove cover</button>}
        </div>
      </div>
    </div>
    {imageError && <p className="phone-app-error" role="alert">{imageError}</p>}
    {notice}
    <div className="phone-app-actions">
      <button type="submit" className="phone-app-button" disabled={disabled || !draft.name.trim()}>
        {category ? 'Save folder' : 'Create folder'}
      </button>
      {category && <button type="button" className="phone-app-button danger" disabled={disabled}
        onClick={() => hasStickers ? setDeleting(open => !open) : onDelete(category)}>Delete folder</button>}
    </div>
    {category && deleting && hasStickers && <div className="phone-app-stack sticker-folder-delete">
      {destinations.length ? <>
        <StickerFolderSelect categories={destinations} value={destination} disabled={disabled} onChange={setDestination}
          label="Move stickers to" />
        <div className="phone-app-actions">
          <button type="button" className="phone-app-button danger" disabled={disabled || destination == null}
            onClick={() => onDelete(category, destination)}>Move and delete folder</button>
        </div>
      </> : <p className="phone-app-muted">Create another folder to move these stickers before deleting this folder.</p>}
    </div>}
  </form>
}
