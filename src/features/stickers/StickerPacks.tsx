import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { StickerCategory } from './library'
import { loadStickerCatalog, stickerPackSource } from './pack-catalog'
import type { StickerPack } from './pack-catalog'

export function StickerPacks({ categories, busy, notice, onInstall, onOpen }: {
  categories: StickerCategory[]
  busy: boolean
  notice: ReactNode
  onInstall: (pack: StickerPack) => void
  onOpen: (category: StickerCategory) => void
}) {
  const [refresh, setRefresh] = useState(0)
  const [packs, setPacks] = useState<StickerPack[]>()
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    void loadStickerCatalog(controller.signal).then(result => {
      if (!controller.signal.aborted) setPacks(result)
    }).catch(error => {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Could not load sticker packs.')
    })
    return () => controller.abort()
  }, [refresh])

  const loading = !packs && !error
  return <div className="phone-app-scroll phone-app-stack">
    <div className="phone-app-actions sticker-pack-actions">
      <a href={stickerPackSource} target="_blank" rel="noreferrer" className="phone-app-button">View on GitHub</a>
      <button type="button" className="phone-app-button" disabled={busy || loading} onClick={() => {
        setError('')
        setPacks(undefined)
        setRefresh(current => current + 1)
      }}>Refresh packs</button>
    </div>
    {notice}
    {error && <p className="phone-app-error" role="alert">{error}</p>}
    {loading && <p className="phone-app-muted" role="status">Loading sticker packs…</p>}
    {packs?.length === 0 && <p className="phone-app-muted">No packs have been published yet.</p>}
    {packs && packs.length > 0 && <ul className="sticker-pack-list">
      {packs.map(pack => {
        const folder = categories.find(category => category.githubPackId === pack.id)
        return <li className="sticker-pack-row" key={pack.id}>
          <div>
            <h2>{pack.name}</h2>
            <p className="phone-app-muted">{pack.files.length} {pack.files.length === 1 ? 'sticker' : 'stickers'}</p>
          </div>
          <button type="button" className={`phone-app-button${folder ? '' : ' primary'}`} disabled={busy}
            aria-label={folder ? `Open installed pack ${pack.name}` : `Install ${pack.name}`}
            onClick={() => folder ? onOpen(folder) : onInstall(pack)}>{folder ? 'Installed · Open' : 'Install'}</button>
        </li>
      })}
    </ul>}
  </div>
}
