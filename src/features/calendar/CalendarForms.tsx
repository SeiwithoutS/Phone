import { useState } from 'react'
import { timeZones, validTimeZone } from '../chat/location'
import { earliestDay, latestDay, moveCalendarDay, normalizeCalendarEvent, reminderChoices, validCalendarDay } from './calendar'
import type { CalendarEvent, CalendarSettings } from './calendar'

export function CalendarSettingsForm({ settings, selected, busy, onSave, onError }: {
  settings: CalendarSettings; selected: string; busy: boolean
  onSave: (settings: CalendarSettings) => void; onError: (message: string) => void
}) {
  const [fixed, setFixed] = useState(Boolean(settings.todayOverride))
  const [day, setDay] = useState(settings.todayOverride || selected)
  const tomorrow = validCalendarDay(day) ? moveCalendarDay(day, 1) : undefined
  return <form className="phone-app-card phone-app-stack calendar-form" onSubmit={event => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const timeZone = String(fields.get('timeZone') ?? '').trim()
    if (timeZone && !validTimeZone(timeZone)) { onError('Enter a time zone from the list or leave it blank for device time.'); return }
    if (fixed && !validCalendarDay(day)) { onError('Choose a valid calendar date.'); return }
    onSave({ timeZone, todayOverride: fixed ? day : '' })
  }}>
    <label>Calendar date
      <select value={fixed ? 'fixed' : 'real'} onChange={event => setFixed(event.target.value === 'fixed')} disabled={busy}>
        <option value="real">Follow the real date</option><option value="fixed">Use a custom date</option>
      </select>
    </label>
    {fixed && <div className="phone-app-stack">
      <label>Current calendar date<input type="date" required min={earliestDay} max={latestDay} value={day}
        onChange={event => setDay(event.target.value)} disabled={busy} /></label>
      <button type="button" className="phone-app-button compact" disabled={!tomorrow || busy}
        onClick={() => { if (tomorrow) setDay(tomorrow) }}>Advance one day</button>
      <small>The custom date stays here until you change it. The clock still follows real time.</small>
    </div>}
    <label>Time zone
      <input type="text" name="timeZone" list="calendar-time-zones" defaultValue={settings.timeZone} placeholder="Use device time zone"
        autoComplete="off" spellCheck={false} maxLength={80} disabled={busy} />
      <datalist id="calendar-time-zones">{['UTC', ...timeZones].map(zone => <option value={zone} key={zone} />)}</datalist>
      <small>The clock and timed events use this time zone.</small>
    </label>
    <button type="submit" className="phone-app-button primary" disabled={busy}>Save settings</button>
  </form>
}

export function CalendarEventForm({ day, event, busy, onSave, onDelete, onError }: {
  day: string; event?: CalendarEvent; busy: boolean
  onSave: (event: CalendarEvent) => void; onDelete: (event: CalendarEvent) => void; onError: (message: string) => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  return <form className="phone-app-card phone-app-stack calendar-form" onSubmit={submit => {
    submit.preventDefault()
    const fields = new FormData(submit.currentTarget)
    const item = normalizeCalendarEvent({ ...Object.fromEntries(fields), id: event?.id ?? crypto.randomUUID(), yearly: fields.has('yearly') })
    if (!item) { onError('Enter a title and a valid event date.'); return }
    onSave(item)
  }}>
    <label>Title<input required type="text" name="title" maxLength={120} defaultValue={event?.title} disabled={busy} /></label>
    <div className="calendar-event-fields">
      <label>Date<input required type="date" name="date" min={earliestDay} max={latestDay} defaultValue={event?.date || day} disabled={busy} /></label>
      <label>Time (optional)<input type="time" name="time" defaultValue={event?.time} disabled={busy} /><small>Leave blank for an all-day event.</small></label>
    </div>
    <label>Notes<textarea name="notes" rows={3} maxLength={500} defaultValue={event?.notes} disabled={busy} /></label>
    <label className="phone-app-check"><input type="checkbox" name="yearly" defaultChecked={event?.yearly} disabled={busy} />Repeat every year</label>
    <label>AI reminder
      <select name="aiReminder" defaultValue={event?.aiReminder ?? 'same-day'} disabled={busy}>
        {reminderChoices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      </select>
      <small>Only chats with calendar reminders enabled receive this event. Private events stay in Calendar.</small>
    </label>
    <div className="phone-app-actions">
      <button type="submit" className="phone-app-button primary" disabled={busy}>Save event</button>
      {event && !confirmDelete && <button type="button" className="phone-app-button danger" disabled={busy}
        onClick={() => setConfirmDelete(true)}>Delete event</button>}
    </div>
    {event && confirmDelete && <div className="phone-app-stack">
      <p className="phone-app-muted">Delete this event{event.yearly ? ' and all of its yearly occurrences' : ''}?</p>
      <div className="phone-app-actions">
        <button type="button" className="phone-app-button danger" disabled={busy} onClick={() => onDelete(event)}>Confirm delete</button>
        <button type="button" className="phone-app-button" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
      </div>
    </div>}
  </form>
}
