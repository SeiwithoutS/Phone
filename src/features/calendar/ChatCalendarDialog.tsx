import { useLayoutEffect, useRef, useState } from 'react'
import { IconButton } from '../../components/icons'
import { runtime } from '../../legacy/runtime/state.js'
import type { LocalDatabase } from '../../storage/database'
import { calendarToday, formatCalendarDay } from './calendar'
import { CalendarEvents } from './CalendarEvents'
import { calendarRemindersForDay } from './reminders'
import { useCalendar } from './useCalendar'

export function ChatCalendarDialog({ database, chatId, onClose, onOpenCalendar }: {
  database: LocalDatabase; chatId: string; onClose: () => void; onOpenCalendar: () => void
}) {
  const [enabled, setEnabled] = useState(runtime.state.chats[chatId]?.settings.calendarReminders === true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const { data, now, loadError } = useCalendar(database)

  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  async function toggle(next: boolean) {
    const chat = runtime.state.chats[chatId]
    if (!chat || busy) return
    setBusy(true)
    setError('')
    try {
      await database.transaction('rw', database.chats, async tx => {
        const saved = await tx.chats.get(chatId)
        if (!saved) throw new Error('This chat was removed.')
        await tx.chats.update(chatId, { settings: { ...saved.settings as object, calendarReminders: next } })
      })
      chat.settings.calendarReminders = next
      setEnabled(next)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save calendar reminders.')
    } finally { setBusy(false) }
  }

  const today = data && calendarToday(data.settings, now)
  const reminders = data && today && calendarRemindersForDay(data.events, today.day)
  return <dialog id="chat-calendar-dialog" ref={dialog} className="qq-chat-dialog phone-feature" aria-labelledby="chat-calendar-heading"
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    onClick={event => { if (!busy && event.target === event.currentTarget) onClose() }}>
    <section className="qq-dialog-body">
      <div className="qq-dialog-header">
        <IconButton icon="close" label="Close Calendar" disabled={busy} onClick={onClose} />
        <h2 id="chat-calendar-heading">Calendar</h2>
        <IconButton icon="calendar" label="Open Calendar app" disabled={busy} onClick={onOpenCalendar} />
      </div>
      <div className="qq-dialog-content phone-app-stack">
        {(error || loadError) && <p className="phone-app-error" role="alert">{error || loadError}</p>}
        <label className="phone-app-check calendar-chat-toggle">
          <input type="checkbox" checked={enabled} disabled={busy || !data} onChange={event => void toggle(event.target.checked)} />
          <span>Send calendar reminders to AI</span>
        </label>
        <p className="phone-app-muted">{enabled ? 'This chat includes the calendar date and reminders when it generates a reply.' :
          'Turn this on to include the calendar date and reminders in this chat’s AI replies.'}</p>
        {!today && !loadError && <p role="status">Loading calendar…</p>}
        {today && reminders && <>
          <div className="calendar-clock">
            <div><strong><time dateTime={today.day}>{formatCalendarDay(today.day)}</time></strong>
              <small>{today.time} · {today.timeZone}</small></div>
          </div>
          <section className="phone-app-stack" aria-label="Today’s reminders">
            <h3>Today’s reminders</h3>
            <CalendarEvents events={reminders.entries.filter(item => item.day === today.day).map(item => item.event)} empty="No reminders for today." />
          </section>
          {reminders.entries.some(item => item.day !== today.day) && <section className="phone-app-stack" aria-label="Tomorrow’s reminders">
            <h3>Tomorrow’s reminders</h3>
            <CalendarEvents events={reminders.entries.filter(item => item.day !== today.day).map(item => item.event)} empty="No reminders for tomorrow." />
          </section>}
          {reminders.omitted > 0 && <p className="phone-app-muted">{reminders.omitted} more reminders in the Calendar app.</p>}
        </>}
      </div>
    </section>
  </dialog>
}
