import { IconButton } from '../../components/icons'
import type { CalendarEvent } from './calendar'

export function CalendarEvents({ events, empty, onEdit }: {
  events: CalendarEvent[]; empty: string; onEdit?: (event: CalendarEvent) => void
}) {
  if (!events.length) return <p className="phone-app-muted">{empty}</p>
  return <ul className="calendar-events">
    {events.map(event => <li key={event.id} className="calendar-event">
      <span className="calendar-event-time">{event.time || 'All day'}</span>
      <div className="calendar-event-details">
        <strong>{event.title}</strong>
        {event.notes && <p>{event.notes}</p>}
        {(event.yearly || event.aiReminder === 'off') && <small>
          {[event.yearly && 'Repeats yearly', event.aiReminder === 'off' && 'Private'].filter(Boolean).join(' · ')}
        </small>}
      </div>
      {onEdit && <IconButton icon="edit" label={'Edit ' + event.title} onClick={() => onEdit(event)} />}
    </li>)}
  </ul>
}
