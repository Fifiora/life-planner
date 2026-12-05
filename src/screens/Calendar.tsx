import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useEvents } from '../data/useEvents'
import { useTable } from '../data/useTable'
import { useRoutineData } from '../data/useRoutineData'
import { dayCompletion, dayMarkers, eventOccurrences, isDate, monthGrid } from '../lib/calendar'
import { addDays, todayCT } from '../lib/dates'
import { monthOnlyTrips, travelByDate } from '../lib/tripDates'
import { monthLabel, shiftMonthKey } from '../lib/format'
import { AgendaList } from '../ui/AgendaList'
import { DaySheet } from '../ui/DaySheet'
import { MonthGrid } from '../ui/MonthGrid'
import { PageHead } from '../ui/PageHead'
import type { Bill, Flight, NightOption, Place, TripPlan } from '../types'
import { money } from '../lib/format'

// The 6-week grid of the last month reaches into the next year, so the range ends one year before 9999.
const MIN_YEAR = 1000
const MAX_YEAR = 9998
const clampMonth = (m: string) => (m < `${MIN_YEAR}-01` ? `${MIN_YEAR}-01` : m > `${MAX_YEAR}-12` ? `${MAX_YEAR}-12` : m)
const MONTH_NAMES = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2000, i, 1)).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }))

export default function Calendar({ initialDate }: { initialDate?: string }) {
  const data = useRoutineData()
  const events = useEvents()
  const nights = useTable<NightOption>('night_options')
  const bills = useTable<Bill>('bills')
  const trips = useTable<TripPlan>('trip_plans')
  const places = useTable<Place>('places')
  const flights = useTable<Flight>('flights')
  const [params] = useSearchParams()
  const linked = params.get('date')
  const linkedDate = isDate(linked) ? linked : null
  const [month, setMonth] = useState(clampMonth((linkedDate ?? initialDate ?? todayCT()).slice(0, 7)))
  const [selected, setSelected] = useState<string | null>(linkedDate)
  const [view, setView] = useState<'month' | 'agenda'>('month')
  const [agendaDays, setAgendaDays] = useState(14)
  const [yearDraft, setYearDraft] = useState<string | null>(null)

  const today = data.today
  const [year, mm] = month.split('-')
  const payoffs = bills.rows.filter((b) => b && b.kind === 'one_time' && b.due_month === month)
  const gridDays = useMemo(() => monthGrid(month).flat(), [month])
  const gridTravel = useMemo(() => travelByDate(gridDays[0], gridDays[gridDays.length - 1], trips.rows, places.rows, flights.rows), [gridDays, trips.rows, places.rows, flights.rows])
  const agendaTravel = useMemo(() => travelByDate(today, addDays(today, agendaDays - 1), trips.rows, places.rows, flights.rows), [today, agendaDays, trips.rows, places.rows, flights.rows])
  const undated = monthOnlyTrips(month, trips.rows, places.rows)
  const travelOn = (date: string) => travelByDate(date, date, trips.rows, places.rows, flights.rows).get(date) ?? []
  const goTo = (m: string) => { setYearDraft(null); setMonth(m) }

  // Daily routines would put the same dots on every day, so dots show events and weekday-specific routines only.
  const dotRoutines = data.routines.filter((r) => r.cadence !== 'daily')
  const travelDays = new Set(gridTravel.keys())
  const markersFor = (date: string) => dayMarkers(date, { routines: dotRoutines, events: events.events, anchor: data.anchor, nights: nights.rows.map((n) => n.slot_date), travelDays, logs: data.logs, memberId: data.me.id })
  const eventCountFor = (date: string) => events.events.filter((e) => eventOccurrences(e, date, date).length > 0).length + (gridTravel.get(date)?.length ?? 0)
  const completionFor = (date: string) => dayCompletion(date, data.routines, data.logs, data.me.id, data.anchor)

  return (
    <div className="stack">
      <PageHead title="Calendar" sub="Everything planned, as far ahead as you like." />

      <section className="card wide">
        <div className="cal-head">
          <button type="button" className="icon-btn" aria-label="Previous month" disabled={month <= `${MIN_YEAR}-01`} onClick={() => goTo(shiftMonthKey(month, -1))}>‹</button>
          <h2 aria-live="polite">{monthLabel(month)}</h2>
          <button type="button" className="icon-btn" aria-label="Next month" disabled={month >= `${MAX_YEAR}-12`} onClick={() => goTo(shiftMonthKey(month, 1))}>›</button>
        </div>

        <div className="cal-tools">
          <button type="button" className="chip" onClick={() => goTo(today.slice(0, 7))}>Today</button>
          <select className="mini-select" aria-label="Month" value={Number(mm)} onChange={(e) => goTo(`${year}-${String(e.target.value).padStart(2, '0')}`)}>
            {MONTH_NAMES.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
          </select>
          <input
            className="mini-select year"
            type="number"
            aria-label="Year"
            value={yearDraft ?? year}
            onChange={(e) => {
              if (e.target.value.length > 4) return
              setYearDraft(e.target.value)
              if (/^\d{4}$/.test(e.target.value) && Number(e.target.value) >= MIN_YEAR && Number(e.target.value) <= MAX_YEAR) setMonth(`${e.target.value}-${mm}`)
            }}
            onBlur={() => setYearDraft(null)}
          />
          <div className="seg-group">
            <button type="button" className={`seg${view === 'month' ? ' active' : ''}`} aria-pressed={view === 'month'} onClick={() => setView('month')}>Month view</button>
            <button type="button" className={`seg${view === 'agenda' ? ' active' : ''}`} aria-pressed={view === 'agenda'} onClick={() => setView('agenda')}>Agenda view</button>
          </div>
        </div>

        {payoffs.length > 0 && (
          <section className="payoffs" aria-label={`Payoffs due in ${monthLabel(month)}`}>
            <div className="subheader">Payoffs due this month</div>
            <ul className="list">
              {payoffs.map((b) => (
                <li key={b.id} className="list-row">
                  <span className="grow" style={{ textDecoration: b.paid ? 'line-through' : undefined, opacity: b.paid ? 0.6 : 1 }}>{b.name}</span>
                  <span>{money(b.amount)}</span>
                  {b.paid && <span className="badge">Paid</span>}
                </li>
              ))}
            </ul>
            <Link to="/finance">Open in Finance</Link>
          </section>
        )}

        {undated.length > 0 && (
          <section className="payoffs" aria-label={`Trips without dates in ${monthLabel(month)}`}>
            <div className="subheader">Trips planned, no dates yet</div>
            <ul className="list">
              {undated.map(({ trip, name }) => (
                <li key={trip.id} className="list-row"><Link className="grow" to={`/travel/trip/${trip.id}`}>{name}</Link></li>
              ))}
            </ul>
          </section>
        )}

        {view === 'month' ? (
          <MonthGrid month={month} today={today} selected={selected} markersFor={markersFor} completionFor={completionFor} eventCountFor={eventCountFor} onSelect={setSelected} />
        ) : (
          <>
            <AgendaList from={today} days={agendaDays} events={events.events} routines={data.routines} anchor={data.anchor} logs={data.logs} memberId={data.me.id} travel={agendaTravel} onSelect={setSelected} />
            <div className="actions">
              <button type="button" className="btn" onClick={() => setAgendaDays((n) => n + 14)}>Show more</button>
            </div>
          </>
        )}
      </section>

      {selected && <DaySheet key={selected} date={selected} onClose={() => setSelected(null)} data={data} events={events} travel={travelOn(selected)} />}
    </div>
  )
}
