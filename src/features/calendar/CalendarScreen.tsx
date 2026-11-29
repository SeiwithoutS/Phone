import { useContext, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { showScreen } from '../../app/routes'
import { Icon, IconButton } from '../../components/icons'
import { PhoneFeatureHeader, Screen, ScreenContext } from '../../components/phone'
import type { LocalDatabase } from '../../storage/database'
import { calendarMonthDays, calendarSettingsId, calendarToday, eventsOnDay, formatCalendarDay, formatCalendarMonth, moveCalendarMonth } from './calendar'
import type { CalendarEvent } from './calendar'
import { CalendarEvents } from './CalendarEvents'
import { CalendarEventForm, CalendarSettingsForm } from './CalendarForms'
import { useCalendar } from './useCalendar'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function CalendarScreen({ database }: { database?: LocalDatabase }) {
  const active = useContext(ScreenContext) === 'calendar-screen'
  const navigate = useNavigate()
  const fromChat = useLocation().state?.from === 'chat'
  return <Screen id="calendar-screen" className="phone-feature">
    {active && database && <Calendar database={database}
      onExit={() => fromChat ? void navigate(-1) : showScreen('home-screen')} />}
  </Screen>
}

function Calendar({ database, onExit }: { database: LocalDatabase; onExit: () => void }) {
  const { data, now, loadError, refresh } = useCalendar(database)
  const [selected, setSelected] = useState<string>()
  const [panel, setPanel] = useState<'month' | 'event' | 'settings'>('month')
  const [editing, setEditing] = useState<CalendarEvent>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function back() {
    if (busy) return
    setError('')
    if (panel === 'month') onExit()
    else setPanel('month')
  }

  function edit(event?: CalendarEvent) {
    setEditing(event)
    setError('')
    setPanel('event')
  }

  async function save(operation: () => Promise<unknown>, nextDay?: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await operation()
      await refresh()
      setSelected(nextDay)
      setPanel('month')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the calendar.')
    } finally { setBusy(false) }
  }

  const today = data && calendarToday(data.settings, now)
  const day = selected ?? today?.day
  const previousMonth = day && moveCalendarMonth(day, -1)
  const nextMonth = day && moveCalendarMonth(day, 1)
  return <>
    <PhoneFeatureHeader title={panel === 'settings' ? 'Calendar settings' : panel === 'event' ? (editing ? 'Edit event' : 'New event') : 'Calendar'}
      onBack={back} backDisabled={busy} actions={panel === 'month' &&
        <IconButton icon="settings" label="Calendar settings" disabled={!data} onClick={() => { setError(''); setPanel('settings') }} />} />
    <div key={panel} className="phone-app-scroll phone-app-stack calendar-scroll">
      {(error || loadError) && <p className="phone-app-error" role="alert">{error || loadError}</p>}
      {!data && !loadError && <p role="status">Loading calendar…</p>}
      {data && today && day && (panel === 'settings'
        ? <CalendarSettingsForm settings={data.settings} selected={day} busy={busy} onError={setError}
          onSave={settings => void save(() => database.calendarSettings.put({ id: calendarSettingsId, ...settings }))} />
        : panel === 'event'
          ? <CalendarEventForm day={day} event={editing} busy={busy} onError={setError} onSave={event => void save(async () => {
            if (!editing) await database.calendarEvents.add(event)
            else if (!await database.calendarEvents.update(event.id, event)) throw new Error('This event was removed.')
          }, editing?.date === event.date ? day : event.date)} onDelete={event => void save(() => database.calendarEvents.delete(event.id), day)} />
          : <>
            <div className="calendar-clock">
              <Icon name="calendar" />
              <div>
                <strong><time dateTime={today.day}>{formatCalendarDay(today.day)}</time></strong>
                <small>{today.time} · {today.timeZone}{data.settings.todayOverride && ' · Custom date'}</small>
              </div>
            </div>
            <section className="phone-app-card calendar-month" aria-labelledby="calendar-month-heading">
              <div className="calendar-month-bar">
                <IconButton icon="back" label="Previous month" disabled={!previousMonth} onClick={() => setSelected(previousMonth || undefined)} />
                <h2 id="calendar-month-heading" aria-live="polite">{formatCalendarMonth(day)}</h2>
                <IconButton icon="next" label="Next month" disabled={!nextMonth} onClick={() => setSelected(nextMonth || undefined)} />
              </div>
              <div className="calendar-days">
                {weekdays.map(weekday => <span className="calendar-weekday" key={weekday} title={weekday}>{weekday}</span>)}
                {calendarMonthDays(day).map((date, index) => {
                  if (!date) return <span key={index} aria-hidden="true" />
                  const count = eventsOnDay(data.events, date).length
                  return <button className="calendar-day" type="button" key={date} data-date={date} data-events={count || undefined}
                    aria-label={`${formatCalendarDay(date)}${count ? `, ${count} ${count === 1 ? 'event' : 'events'}` : ''}`}
                    aria-current={date === today.day ? 'date' : undefined} aria-pressed={date === day} onClick={() => setSelected(date)}>
                    {Number(date.slice(-2))}
                  </button>
                })}
              </div>
            </section>
            <section className="phone-app-card phone-app-stack" aria-labelledby="calendar-agenda-heading">
              <div className="calendar-agenda-heading">
                <h2 id="calendar-agenda-heading">{day === today.day ? 'Today’s events' : formatCalendarDay(day)}</h2>
                <div className="phone-app-actions">
                  {day !== today.day && <button type="button" className="phone-app-button compact" onClick={() => setSelected(undefined)}>Today</button>}
                  <button type="button" className="phone-app-button compact primary calendar-add" onClick={() => edit()}>
                    <Icon name="plus" />New event
                  </button>
                </div>
              </div>
              <CalendarEvents events={eventsOnDay(data.events, day)} empty="No events on this date." onEdit={edit} />
            </section>
          </>)}
    </div>
  </>
}
