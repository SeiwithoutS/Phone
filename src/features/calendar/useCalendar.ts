import { useEffect, useState } from 'react'
import type { LocalDatabase } from '../../storage/database'
import { loadCalendar } from './calendar'

export function useCalendar(database: LocalDatabase) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadCalendar>>>()
  const [loadError, setLoadError] = useState('')
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let active = true
    void loadCalendar(database).then(result => { if (active) setData(result) })
      .catch(() => { if (active) setLoadError('Could not load the calendar.') })
    const refreshClock = () => setNow(new Date())
    const timer = window.setInterval(refreshClock, 1000 * 15)
    window.addEventListener('focus', refreshClock)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshClock)
    }
  }, [database])

  return { data, now, loadError, refresh: async () => setData(await loadCalendar(database)) }
}
