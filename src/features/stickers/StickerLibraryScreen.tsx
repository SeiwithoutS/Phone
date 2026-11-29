import { useContext, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { IconButton } from '../../components/icons'
import { HeaderSaveButton, PhoneFeatureHeader, Screen, ScreenContext } from '../../components/phone'
import { showScreen } from '../../app/routes'
import { showCustomConfirm } from '../../legacy/dialogs/dialogs.js'
import { runtime } from '../../legacy/runtime/state.js'
import { imageSource } from '../../runtime/files'
import type { LocalDatabase } from '../../storage/database'
import { assignStickerCategory, categoryKey, createStickerCategory, deleteStickerCategory, filterByStickerCreation, importStickers,
  installStickerPack, loadStickers, parseStickerLinks, readStickerFile, saveSticker, stickerFolderColor, updateStickerCategory } from './library'
import type { Sticker, StickerCategory, StickerCategoryId, StickerCreationFilter, StickerFolder, StickerInput } from './library'
import { StickerDateSort } from './StickerDateSort'
import { StickerDeviceTab } from './StickerDeviceTab'
import { CreateFolderToImport, StickerFolderChats, StickerFolderEditor, StickerFolders, StickerFolderSelect } from './StickerFolders'
import { StickerImage } from './StickerImage'
import { StickerPacks } from './StickerPacks'
import { downloadPackImage, maxStickerPackBytes } from './pack-catalog'
import type { StickerPack } from './pack-catalog'

const stickerTabs = [
  { id: 'library', label: 'Library' },
  { id: 'links', label: 'Add sticker link' },
  { id: 'device', label: 'Add local sticker' },
] as const
type StickerTab = (typeof stickerTabs)[number]['id']
const defaultDates: StickerCreationFilter = { order: 'newest', from: '', through: '' }

export function StickerLibraryScreen({ database }: { database?: LocalDatabase }) {
  const active = useContext(ScreenContext) === 'sticker-library-screen'
  const { state } = useLocation()
  return <Screen id="sticker-library-screen" className="phone-feature">
    {active && database && <StickerLibrary database={database} fromChat={state?.stickerChatId}
      initialTab={state?.stickerTab === 'device' ? 'device' : 'library'} initialFolder={state?.stickerFolderKey} />}
  </Screen>
}

function StickerLibrary({ database, fromChat, initialTab, initialFolder }: {
  database: LocalDatabase; fromChat?: string; initialTab: StickerTab; initialFolder?: string
}) {
  const navigate = useNavigate()
  const [tab, setTab] = useState(initialTab)
  const [stickers, setStickers] = useState<Sticker[]>([])
  const [categories, setCategories] = useState<StickerCategory[]>([])
  const [folderKey, setFolderKey] = useState(initialFolder)
  const [linkFolderId, setLinkFolderId] = useState<StickerCategoryId>()
  const [folderSearch, setFolderSearch] = useState('')
  const [stickerSearch, setStickerSearch] = useState('')
  const [folderDates, setFolderDates] = useState(defaultDates)
  const [stickerDates, setStickerDates] = useState(defaultDates)
  const [editing, setEditing] = useState<Sticker>()
  const [folderEditor, setFolderEditor] = useState<StickerCategory | null>()
  const [browsingPacks, setBrowsingPacks] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const chats = Object.values(runtime.state.chats).flatMap(chat => chat ? [chat] : [])
    .sort((left, right) => left.name.localeCompare(right.name))
  const categoryOptions = [...categories].sort((a, b) => a.name.localeCompare(b.name))
  const folder = categories.find(category => categoryKey(category.id) === folderKey)
  const linkFolder = categories.find(category => categoryKey(category.id) === categoryKey(linkFolderId ?? folder?.id))
  const editingFolder = folderEditor !== undefined
  const showingEditor = editingFolder || Boolean(editing) || browsingPacks
  const folderNeedle = folderSearch.trim().toLocaleLowerCase()
  const stickerNeedle = stickerSearch.trim().toLocaleLowerCase()
  const matchingFolders = new Set(stickers.filter(sticker => sticker.name.toLocaleLowerCase().includes(folderNeedle))
    .map(sticker => categoryKey(sticker.categoryId)))
  const visibleFolders = filterByStickerCreation(categories.filter(category =>
    category.name.toLocaleLowerCase().includes(folderNeedle) || matchingFolders.has(categoryKey(category.id))), folderDates)
  const visibleStickers = folder ? filterByStickerCreation(stickers.filter(sticker =>
    categoryKey(sticker.categoryId) === folderKey && sticker.name.toLocaleLowerCase().includes(stickerNeedle)), stickerDates) : []

  async function reload() {
    const [nextStickers, nextCategories] = await Promise.all([loadStickers(database), database.stickerCategories.toArray()])
    setStickers(nextStickers)
    setCategories(nextCategories as StickerCategory[])
    setLoaded(true)
  }

  useEffect(() => { void reload().catch(() => setError('Could not load stickers.')) }, [database])

  function clearNotice() {
    setError('')
    setStatus('')
  }

  async function run(action: () => Promise<string>) {
    if (busy) return false
    setBusy(true)
    clearNotice()
    try {
      setStatus(await action())
      await reload().catch(() => setError('Changes were saved, but the library could not refresh.'))
      return true
    } catch (failure) {
      setStatus('')
      setError(failure instanceof Error ? failure.message : 'Could not update the sticker library.')
      return false
    } finally { setBusy(false) }
  }

  function openFolder(id: StickerCategoryId) {
    setFolderKey(categoryKey(id))
    setStickerSearch('')
    setStickerDates(current => ({ ...current, from: '', through: '' }))
  }

  async function removeSticker(sticker: Sticker) {
    if (!await showCustomConfirm('Delete sticker', 'Remove this sticker from the library?', { confirmButtonClass: 'btn-danger' })) return
    await run(async () => {
      await database.userStickers.delete(sticker.id)
      setEditing(undefined)
      return 'Sticker deleted.'
    })
  }

  async function saveImported(entries: StickerInput[], id: StickerCategoryId, skipped = 0) {
    const saved = await run(async () => {
      if (!entries.length) throw new Error('Enter at least one sticker name and image link.')
      await importStickers(database, entries, id)
      const message = 'Imported ' + entries.length + (entries.length === 1 ? ' sticker.' : ' stickers.')
      return message + (skipped ? ' Skipped ' + skipped + ' invalid lines.' : '')
    })
    if (saved) {
      openFolder(id)
      setTab('library')
    }
    return saved
  }

  async function installPack(pack: StickerPack) {
    await run(async () => {
      setStatus(`Installing ${pack.name}…`)
      let remaining = maxStickerPackBytes
      async function readImage(file: string) {
        const image = await downloadPackImage(pack.id, file, remaining)
        remaining -= image.size
        return readStickerFile(image)
      }
      const stickers: StickerInput[] = []
      let cover = ''
      for (const [index, file] of pack.files.entries()) {
        const sticker = await readImage(file)
        if (file === pack.cover) cover = sticker.url
        stickers.push({ ...sticker, name: pack.names?.[index] ?? sticker.name })
      }
      if (pack.cover && !cover) cover = (await readImage(pack.cover)).url
      const name = await installStickerPack(database, pack.id, {
        name: pack.name, cover, color: stickerFolderColor(pack.color),
      }, stickers)
      return `Installed ${name}.`
    })
  }

  function changeTab(next: StickerTab) {
    if (next === tab) return
    setTab(next)
    clearNotice()
  }

  function openFolderEditor(target: StickerCategory | null) {
    setFolderEditor(target)
    clearNotice()
  }

  async function saveFolder(draft: StickerFolder) {
    await run(async () => {
      if (folderEditor) await updateStickerCategory(database, folderEditor.id, draft)
      else {
        const id = await createStickerCategory(database, draft)
        if (tab === 'links') setLinkFolderId(id)
        openFolder(id)
      }
      setFolderEditor(undefined)
      return folderEditor ? 'Folder saved.' : 'Folder created.'
    })
  }

  async function removeFolder(target: StickerCategory, destination?: StickerCategoryId) {
    const message = destination == null ? 'Delete this folder?' : 'Move all its stickers to the selected folder and delete this folder?'
    if (!await showCustomConfirm('Delete folder', message, { confirmButtonClass: 'btn-danger' })) return
    await run(async () => {
      await deleteStickerCategory(database, target.id, destination)
      if (folderKey === categoryKey(target.id)) setFolderKey(undefined)
      if (linkFolderId === target.id) setLinkFolderId(undefined)
      setFolderEditor(undefined)
      return 'Folder deleted.'
    })
  }

  const alert = <>
    {error && <p className="phone-app-error" role="alert">{error}</p>}
    {status && <p className="phone-app-muted" role="status">{status}</p>}
    {!loaded && !error && <p className="phone-app-muted" role="status">Loading folders…</p>}
  </>

  return <>
    <PhoneFeatureHeader title={editingFolder ? (folderEditor ? 'Edit folder' : 'New folder') : editing ? 'Edit sticker' : browsingPacks ? 'Sticker packs' :
      (tab === 'library' && folder ? folder.name : 'Stickers')}
      backDisabled={busy} actions={editing && <>
        <IconButton icon="trash" label="Delete sticker" disabled={busy} onClick={() => void removeSticker(editing)} />
        <HeaderSaveButton form="sticker-edit-form" label="Save sticker" disabled={busy || editing.categoryId == null} />
      </>} onBack={() => {
        clearNotice()
        if (editingFolder) setFolderEditor(undefined)
        else if (editing) setEditing(undefined)
        else if (browsingPacks) setBrowsingPacks(false)
        else if (tab === 'library' && folder) setFolderKey(undefined)
        else if (fromChat) void navigate(-1)
        else showScreen('home-screen')
      }} />
    {editingFolder ? <StickerFolderEditor category={folderEditor}
      destinations={categoryOptions.filter(category => category.id !== folderEditor?.id)}
      hasStickers={Boolean(folderEditor && stickers.some(sticker => categoryKey(sticker.categoryId) === categoryKey(folderEditor.id)))}
      busy={busy} notice={alert} onSave={draft => void saveFolder(draft)} onDelete={(target, destination) => void removeFolder(target, destination)} />
    : editing ? <form id="sticker-edit-form" className="phone-app-scroll phone-app-stack" onSubmit={event => {
      event.preventDefault()
      const name = editing.name.trim()
      const url = imageSource(editing.url)
      if (!name || !url) { setError('Enter a name and a supported image.'); return }
      void run(async () => {
        await saveSticker(database, { ...editing, name, url })
        setEditing(undefined)
        return 'Sticker saved.'
      })
    }}>
      <StickerImage sticker={editing} className="sticker-library-preview" />
      <label>Name<input required value={editing.name} disabled={busy}
        onChange={event => setEditing({ ...editing, name: event.target.value })} /></label>
      {!editing.url.startsWith('data:') && <label>Image URL<input type="url" required value={editing.url} disabled={busy}
        onChange={event => setEditing({ ...editing, url: event.target.value })} /></label>}
      <StickerFolderSelect categories={categoryOptions} value={editing.categoryId ?? undefined} disabled={busy}
        onChange={categoryId => setEditing({ ...editing, categoryId })} />
      <details className="settings-disclosure">
        <summary>Individual chat access</summary>
        <fieldset className="sticker-chat-links" aria-label="Individual chat access">
          {chats.length === 0 && <p className="phone-app-muted">No characters or groups yet.</p>}
          {chats.map(chat => {
            const inherited = chat.settings.stickerCategoryIds?.some(id => categoryKey(id) === categoryKey(editing.categoryId)) === true
            const direct = editing.chatIds?.includes(chat.id) === true
            return <label className="phone-app-check" key={chat.id}>
              <input type="checkbox" checked={direct || inherited} disabled={inherited || busy} onChange={event => setEditing({ ...editing,
                chatIds: event.target.checked ? [...(editing.chatIds ?? []), chat.id] : editing.chatIds?.filter(id => id !== chat.id) })} />
              {chat.name}{inherited && <small>Via folder</small>}
            </label>
          })}
        </fieldset>
      </details>
      {alert}
    </form> : browsingPacks ? <StickerPacks categories={categories} busy={busy} notice={alert}
      onInstall={pack => void installPack(pack)} onOpen={category => {
        openFolder(category.id)
        clearNotice()
        setBrowsingPacks(false)
      }} /> : <>
      <div className="sticker-library-tabs" role="tablist" aria-label="Sticker library tabs">
        {stickerTabs.map(({ id, label }, index) => <button type="button" key={id} id={`sticker-${id}-tab`}
          role="tab" aria-selected={tab === id} aria-controls={`sticker-${id}-panel`} tabIndex={tab === id ? 0 : -1}
          disabled={busy} onClick={() => changeTab(id)} onKeyDown={event => {
            const offset = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? stickerTabs.length - 1
              : offset ? (index + offset + stickerTabs.length) % stickerTabs.length : undefined
            if (next === undefined) return
            event.preventDefault()
            const nextId = stickerTabs[next].id
            changeTab(nextId)
            document.getElementById(`sticker-${nextId}-tab`)?.focus()
          }}>{label}</button>)}
      </div>
      <div key={folder ? categoryKey(folder.id) : 'folders'} id="sticker-library-panel" className="phone-app-scroll phone-app-stack sticker-tab-panel"
        role="tabpanel" aria-labelledby="sticker-library-tab" hidden={tab !== 'library'}>
        {alert}
        {loaded && <div className="sticker-library-search">
          <label>Search<input type="search" value={folder ? stickerSearch : folderSearch}
            placeholder={folder ? 'Sticker name' : 'Folder or sticker name'}
            onChange={event => (folder ? setStickerSearch : setFolderSearch)(event.target.value)} /></label>
          {tab === 'library' && <StickerDateSort value={folder ? stickerDates : folderDates} busy={busy}
            onChange={folder ? setStickerDates : setFolderDates} />}
        </div>}
        {folder ? <>
          <details className="settings-disclosure">
            <summary>Assign to chat</summary>
            <form className="phone-app-stack" onSubmit={event => {
              event.preventDefault()
              const selected = new FormData(event.currentTarget).getAll('linked-chat').map(String)
              void run(async () => {
                await assignStickerCategory(database, folder.id, selected)
                return 'Assignments saved.'
              })
            }}>
              <StickerFolderChats chats={chats} id={folder.id} name={folder.name} busy={busy} />
              {chats.length > 0 && <button type="submit" className="phone-app-button compact" disabled={busy}>Save assignments</button>}
            </form>
          </details>
          {!visibleStickers.length && <p className="phone-app-muted">
            {stickerNeedle || stickerDates.from || stickerDates.through ? 'No stickers match this search.' : 'This folder is empty.'}
          </p>}
          <div className="sticker-library-grid">
            {visibleStickers.map(sticker => <button type="button" key={sticker.id} className="sticker-saved-card"
              disabled={busy} aria-label={'Edit ' + sticker.name} onClick={() => { setEditing(sticker); clearNotice() }}>
              <StickerImage sticker={sticker} />
              <span>{sticker.name}</span>
            </button>)}
          </div>
        </> : loaded && <StickerFolders categories={visibleFolders} busy={busy}
          empty={categories.length ? 'No folders match this search.' : 'No folders yet.'}
          onOpen={target => { openFolder(target.id); clearNotice() }} onEdit={openFolderEditor} onCreate={() => openFolderEditor(null)}
          onBrowsePacks={() => { clearNotice(); setBrowsingPacks(true) }} />}
      </div>
    </>}
    <div id="sticker-links-panel" className="phone-app-scroll phone-app-stack sticker-tab-panel"
      role="tabpanel" aria-labelledby="sticker-links-tab" hidden={showingEditor || tab !== 'links'}>
      {alert}
      {loaded && !categories.length && <CreateFolderToImport onCreate={() => openFolderEditor(null)} busy={busy} />}
      {categories.length > 0 && <form className="phone-app-stack" onSubmit={event => {
        event.preventDefault()
        if (!linkFolder) return
        const form = event.currentTarget
        const { stickers, skipped } = parseStickerLinks(String(new FormData(form).get('links')))
        void saveImported(stickers, linkFolder.id, skipped).then(saved => {
          if (!saved) return
          form.reset()
          setLinkFolderId(undefined)
        })
      }}>
        <StickerFolderSelect categories={categoryOptions} value={linkFolder?.id} disabled={busy} onChange={setLinkFolderId} />
        <label>One name and URL per line
          <textarea name="links" required rows={5} disabled={busy || !linkFolder} placeholder="Happy: https://example.com/happy.gif"
            onChange={() => { if (linkFolder) setLinkFolderId(linkFolder.id) }} />
        </label>
        <div className="phone-app-actions">
          <button type="submit" className="phone-app-button" disabled={busy || !linkFolder}>Import sticker links</button>
        </div>
      </form>}
    </div>
    <StickerDeviceTab active={!showingEditor && tab === 'device'} categories={categoryOptions} defaultCategory={folder?.id} loaded={loaded}
      busy={busy} notice={alert} onCreate={() => openFolderEditor(null)} onSave={saveImported} />
  </>
}
