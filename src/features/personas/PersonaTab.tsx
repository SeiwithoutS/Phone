import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon, IconButton } from '../../components/icons'
import type { LocalDatabase } from '../../storage/database'
import { downloadJson, fileDataUrl, imageSource } from '../../runtime/files'
import { FilePicker } from '../../components/phone'
import { showCustomConfirm } from '../../legacy/dialogs/dialogs.js'
import { runtime } from '../../legacy/runtime/state.js'
import { LocationFields, readLocationFields } from '../chat/LocationFields'
import { resolveTimeZone } from '../chat/location'
import { exportPersonas, mergePersonaImport, readPersonaImport } from './transfer'
import type { Persona } from './transfer'

const empty = () => ({ id: crypto.randomUUID(), name: '', avatar: '', persona: '' })
const defaultKey = 'default-persona'
const eventName = 'eephone:personas'
const label = (entry: Persona) => entry.name || entry.persona?.split('\n')[0]?.slice(0, 36) || 'Persona'

export function PersonaTab({ database }: { database?: LocalDatabase }) {
  const [personas, setPersonas] = useState<Persona[]>([])
  const [selected, setSelected] = useState('')
  const [draft, setDraft] = useState<Persona>()
  const [chatId, setChatId] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const current = personas.find(entry => entry.id === selected)
  const chats = Object.values(runtime.state.chats).filter(chat => chat !== undefined).filter(chat => !chat.isGroup)

  useEffect(() => {
    if (!database) return
    let mounted = true
    const refresh = () => void database.personaPresets.toArray().then(rows => {
      if (mounted) setPersonas(rows as Persona[])
    }).catch(() => { if (mounted) setNotice('Could not load personas.') })
    refresh()
    window.addEventListener(eventName, refresh)
    return () => { mounted = false; window.removeEventListener(eventName, refresh) }
  }, [database])

  useEffect(() => {
    if (!personas.some(entry => entry.id === selected)) {
      const preferred = personas.find(entry => entry.id === database?.getPreference(defaultKey))
      setSelected(preferred?.id || personas[0]?.id || '')
    }
  }, [database, personas, selected])

  async function act(operation: () => Promise<void>) {
    if (!database || busy) return
    setBusy(true)
    setNotice('')
    try { await operation() }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Could not save persona.') }
    finally { setBusy(false) }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft || !database) return
    const name = draft.name?.trim()
    if (!name || /[<>"]/.test(name)) { setNotice('Enter a display name without angle brackets or quotes.'); return }
    if (draft.avatar && !imageSource(draft.avatar)) { setNotice('Choose an image or use a valid image URL.'); return }
    await act(async () => {
      const next = { ...draft, name, persona: draft.persona.trim(), ...readLocationFields('persona-location') }
      await database.personaPresets.put(next)
      const rows = await database.personaPresets.toArray()
      runtime.state.personaPresets = rows as typeof runtime.state.personaPresets
      setPersonas(rows as Persona[])
      setSelected(next.id)
      setDraft(undefined)
    })
  }

  async function remove(entry: Persona) {
    if (!database) return
    await act(async () => {
      const confirmed = await showCustomConfirm('Delete persona', `Permanently delete “${label(entry)}”?`, {
        confirmButtonClass: 'btn-danger', confirmText: 'Delete persona',
      })
      if (!confirmed) return
      await database.transaction('rw', 'personaPresets', 'deviceSettings', async tx => {
        await tx.personaPresets.delete(entry.id)
        const preferred = await tx.deviceSettings.get(defaultKey)
        if (preferred?.value === entry.id) await tx.deviceSettings.delete(defaultKey)
      })
      runtime.state.personaPresets = runtime.state.personaPresets.filter(row => row.id !== entry.id)
      setPersonas(rows => rows.filter(row => row.id !== entry.id))
      setNotice('Persona deleted.')
    })
  }

  function importPersonas(files: File[]) {
    if (!database || !files.length) return
    void act(async () => {
      const json = files.filter(file => /\.json$/i.test(file.name))
      if (json.length !== 1) throw new Error('Select one persona backup JSON, with optional avatar images.')
      let data: unknown
      try { data = JSON.parse((await json[0].text()).replace(/^\uFEFF/, '')) }
      catch { throw new Error('Could not read the persona backup JSON.') }
      const backup = readPersonaImport(data)
      if (!backup.entries.length) throw new Error('This backup has no personas.')
      const images = new Map(files.filter(file => file.type.startsWith('image/')).map(file => [file.name, file]))
      for (const { row, avatarFile } of backup.entries) {
        const image = avatarFile ? images.get(avatarFile) : undefined
        if (image) {
          row.avatar = imageSource(await fileDataUrl(image))
          if (!row.avatar) throw new Error('An avatar uses an unsupported image format.')
        }
      }
      const { added, updated } = await database.transaction('rw', 'personaPresets', 'deviceSettings', async tx => {
        const current = await tx.personaPresets.toArray() as Persona[]
        const result = mergePersonaImport(current, backup)
        if (result.added.length) await tx.personaPresets.bulkAdd(result.added)
        if (result.updated.length) await tx.personaPresets.bulkPut(result.updated)
        const currentDefault = (await tx.deviceSettings.get(defaultKey))?.value
        if (result.preferred && !current.some(row => row.id === currentDefault)) {
          await tx.deviceSettings.put({ id: defaultKey, value: result.preferred })
        }
        return result
      })
      const rows = await database.personaPresets.toArray() as Persona[]
      runtime.state.personaPresets = rows
      setPersonas(rows)
      if (added[0]) setSelected(added[0].id)
      setNotice([
        added.length ? `Imported ${added.length} persona${added.length === 1 ? '' : 's'}.` : '',
        updated.length ? `Added ${updated.length} avatar${updated.length === 1 ? '' : 's'}.` : '',
        backup.entries.length > added.length + updated.length ? 'Existing personas were skipped.' : '',
      ].filter(Boolean).join(' '))
    })
  }

  return <section className="persona-tab phone-app-stack">
    {draft ? <form className="phone-app-card phone-app-stack" onSubmit={save}>
      <h2>{personas.some(entry => entry.id === draft.id) ? 'Edit persona' : 'New persona'}</h2>
      <label>Display name<input required maxLength={72} value={draft.name || ''} onChange={event =>
        setDraft({ ...draft, name: event.target.value })} /></label>
      <label>Description<textarea rows={5} maxLength={10000} value={draft.persona} onChange={event =>
        setDraft({ ...draft, persona: event.target.value })} /></label>
      <LocationFields key={draft.id} prefix="persona-location" cityLabel="My city" zoneLabel="My time zone" initial={draft} />
      <label>Avatar URL<input type="url" value={draft.avatar.startsWith('data:') ? '' : draft.avatar}
        onChange={event => setDraft({ ...draft, avatar: event.target.value })} /></label>
      <label>Upload avatar<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp" onChange={async event => {
        const file = event.currentTarget.files?.[0]
        if (!file) return
        try {
          const avatar = await fileDataUrl(file)
          setDraft(value => value?.id === draft.id ? { ...value, avatar } : value)
        } catch { setNotice('Could not read the avatar.') }
      }} /></label>
      <div className="phone-app-actions">
        <button type="submit" className="phone-app-button primary" disabled={busy}>Save persona</button>
        <button type="button" className="phone-app-button" disabled={busy} onClick={() => setDraft(undefined)}>Cancel</button>
      </div>
    </form> : <>
      <div className="bank-row"><h2>My personas</h2>
        <IconButton icon="plus" label="New persona" disabled={busy} onClick={() => { setNotice(''); setDraft(empty()) }} />
      </div>
      <div className="phone-app-actions">
        <FilePicker id="persona-import-input" accept=".json,image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp" multiple onChange={event => {
          const files = Array.from(event.currentTarget.files ?? [])
          event.currentTarget.value = ''
          importPersonas(files)
        }} />
        <button type="button" className="phone-app-button" disabled={!database || busy}
          onClick={() => document.getElementById('persona-import-input')?.click()}>Import personas</button>
        <button type="button" className="phone-app-button" disabled={!personas.length || busy} onClick={() =>
          downloadJson(exportPersonas(personas, database?.getPreference(defaultKey)), 'eephone-personas')}>Export personas</button>
      </div>
      {personas.length > 0 ? <div className="persona-picker">
        {personas.map(entry => <button type="button" key={entry.id} aria-pressed={selected === entry.id}
          onClick={() => { setSelected(entry.id); setNotice('') }}>
          {imageSource(entry.avatar) ? <img src={entry.avatar} alt="" /> : <Icon name="profile" />}
          <span>{label(entry)}</span>
        </button>)}
      </div> : <p className="phone-app-muted">Create a persona to choose how characters see you.</p>}
      {current && <article className="phone-app-card phone-app-stack">
        <div className="bank-row"><h2>{label(current)}</h2><div className="phone-app-actions">
          <IconButton icon="edit" label="Edit persona" onClick={() => setDraft({ ...current, name: current.name || label(current) })} />
          <IconButton icon="trash" label="Delete persona" onClick={() => void remove(current)} />
        </div></div>
        {current.persona && <p className="persona-description">{current.persona}</p>}
        {(current.location || current.timeZone) && <small>
          {[current.location, resolveTimeZone(current.location, current.timeZone).zone].filter(Boolean).join(' · ')}
        </small>}
        {database?.getPreference(defaultKey) === current.id ? <small>Default for new chats</small> :
          <button type="button" className="phone-app-button" disabled={busy} onClick={() => void act(async () => {
            await database?.deviceSettings.put({ id: defaultKey, value: current.id })
            setNotice('Default persona updated.')
          })}>Set as default</button>}
        {chats.length > 0 && <div className="phone-app-two">
          <select aria-label="Choose a chat" value={chatId} onChange={event => setChatId(event.target.value)}>
            <option value="">Choose a chat</option>
            {chats.map(chat => <option key={chat.id} value={chat.id}>{chat.name}</option>)}
          </select>
          <button type="button" className="phone-app-button primary" disabled={!chatId || busy} onClick={() => void act(async () => {
            const chat = runtime.state.chats[chatId]
            if (!chat) return
            const changes = { myNickname: current.name || 'You', myAvatar: current.avatar || runtime.defaultAvatar, myPersona: current.persona,
              userLocation: current.location ?? '', userTimeZone: current.timeZone ?? '' }
            await database?.transaction('rw', 'chats', async tx => {
              const stored = await tx.chats.get(chatId)
              if (!stored) throw new Error('This chat was removed.')
              await tx.chats.update(chatId, { settings: { ...stored.settings as object, ...changes } })
            })
            Object.assign(chat.settings, changes)
            setNotice('Persona applied to ' + chat.name + '.')
          })}>Apply to chat</button>
        </div>}
      </article>}
    </>}
    {notice && <p role="status">{notice}</p>}
  </section>
}
