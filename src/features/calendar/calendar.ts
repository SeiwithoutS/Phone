import type { LocalDatabase } from '../../storage/database'
import { localDateKey, resolveTimeZone, validTimeZone } from '../chat/location'

export type CalendarSettings = { todayOverride: string; timeZone: string }
export type CalendarReminder = 'off' | 'same-day' | 'day-before'
export type CalendarEvent = {
  id: string; title: string; date: string; time: string; notes: string; yearly: boolean; aiReminder: CalendarReminder
}

export const calendarSettingsId = 'main'
export const earliestDay = '0001-01-01'
export const latestDay = '9999-12-31'
export const reminderChoices = [
  { value: 'same-day', label: 'On the event day' },
  { value: 'day-before', label: 'On the event day and the day before' },
  { value: 'off', label: 'Private' },
] as const

const dayFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', dateStyle: 'full' })
const monthFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' })
const dateAtUtc = (day: string) => new Date(day + 'T00:00:00Z')

export function validCalendarDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < earliestDay || value > latestDay) return false
  const date = dateAtUtc(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export const formatCalendarDay = (day: string) => dayFormat.format(dateAtUtc(day))
export const formatCalendarMonth = (day: string) => monthFormat.format(dateAtUtc(day))

export function moveCalendarDay(day: string, count: number) {
  const date = dateAtUtc(day)
  date.setUTCDate(date.getUTCDate() + count)
  const next = date.toISOString().split('T')[0]!
  return validCalendarDay(next) ? next : undefined
}

export function moveCalendarMonth(day: string, count: number) {
  const date = dateAtUtc(day)
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + count)
  const next = date.toISOString().split('T')[0]!
  return validCalendarDay(next) ? next : undefined
}

export function calendarMonthDays(day: string) {
  const first = day.slice(0, 7) + '-01'
  const weekday = (dateAtUtc(first).getUTCDay() + 6) % 7
  const followingMonth = moveCalendarMonth(first, 1)
  const days = Array<string | null>(weekday).fill(null)
  for (let date: string | undefined = first; date && date !== followingMonth; date = moveCalendarDay(date, 1)) days.push(date)
  return days
}

export function calendarClock(now: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now)
}

export function calendarToday(settings: CalendarSettings, now: Date) {
  const timeZone = resolveTimeZone('', settings.timeZone).zone
  const day = settings.todayOverride || localDateKey(timeZone, now)
  return { day, timeZone, time: calendarClock(now, timeZone) }
}

export function eventsOnDay(events: CalendarEvent[], day: string) {
  return events.filter(event => event.date === day || (event.yearly && day > event.date && event.date.slice(5) === day.slice(5)))
    .sort((left, right) => left.time.localeCompare(right.time) || left.title.localeCompare(right.title))
}

export function normalizeCalendarEvent(row: Record<string, unknown>): CalendarEvent | undefined {
  const { id, date, time, title, notes, yearly, aiReminder } = row
  if (typeof id !== 'string' || !validCalendarDay(date) || typeof title !== 'string' || !title.trim()) return
  return {
    id, date, title: title.trim().slice(0, 120), time: typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : '',
    notes: typeof notes === 'string' ? notes.trim().slice(0, 500) : '', yearly: yearly === true,
    aiReminder: aiReminder === 'same-day' || aiReminder === 'day-before' ? aiReminder : 'off',
  }
}

export async function loadCalendar(database: LocalDatabase) {
  const [row, rows] = await Promise.all([database.calendarSettings.get(calendarSettingsId), database.calendarEvents.toArray()])
  const settings: CalendarSettings = {
    todayOverride: validCalendarDay(row?.todayOverride) ? row.todayOverride : '',
    timeZone: validTimeZone(row?.timeZone) ? row.timeZone : '',
  }
  const events = rows.map(normalizeCalendarEvent).filter(event => event !== undefined)
  return { settings, events }
}
