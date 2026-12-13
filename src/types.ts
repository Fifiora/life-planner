export type Bucket = 'health' | 'study' | 'travel' | 'food' | 'finance'
export type SubBucket = 'physical' | 'mental' | 'spiritual'
export type Cadence = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly'

export interface Member {
  id: string
  user_id?: string
  display_name: string
  color: string
}

export interface Routine {
  id: string
  name: string
  bucket: Bucket
  sub_bucket?: SubBucket | null
  cadence: Cadence
  times_per_period: number
  applies_to: string // 'both' or a member id
  place: string | null
  time_rule: string | null // e.g. 'before 22:30', 'after 04:00'
  weekday: number | null // 0=Sun .. 6=Sat
  active: boolean
  shared?: boolean // true: either partner ticking counts; false/absent: each person ticks their own
}

export interface RoutineLog {
  id: string
  routine_id: string
  member_id: string
  date: string // YYYY-MM-DD (Chicago)
  done: boolean
  value: string | null
}

export interface Bill {
  id: string
  name: string
  amount: number
  category: string
  kind: 'recurring' | 'one_time'
  due_month: string | null // YYYY-MM, required for one_time
  paid: boolean
  cancel_status?: '' | 'could' | 'cancelled' // marking a subscription as one you could cancel / did cancel
  one_off?: boolean // a bill added for one month only (not a payoff): it counts in its due month and stays out of the payoff progress
  paid_amount?: number | null // payoffs: what has really been paid (part of it, or more); empty means none, or all once paid
}

export interface Income {
  id: string
  name: string
  monthly_amount: number
}

export interface Place {
  id: string
  name: string
  drive_hours: number
  rank: number
  visited: boolean
  notes?: string | null
  est_cost?: number | null
  lat?: number | null
  lng?: number | null
  visited_on?: string | null
  /** One-way road miles from the saved route, with the start and pin it was measured between. */
  route_miles?: number | null
  route_key?: string | null
  /** A note about the visit (kept apart from the wishlist note). */
  journal?: string | null
}

export interface TripPlan {
  id: string
  place_id: string
  planned_month: string
  status: 'planned' | 'done'
  /** Optional exact dates (YYYY-MM-DD). When a start date is set, planned_month is its month. */
  start_date?: string | null
  end_date?: string | null
  stay?: string | null
  notes?: string | null
  /** null or missing = decide from the flights: driving unless a flight is logged for the trip. */
  drive?: boolean | null
}

/** One packing item on a trip, one row each so two phones rarely clash. */
export interface TripItem {
  id: string
  trip_id: string
  text: string
  done: boolean
  added_by: string
}

/** Where one phone is right now. One row per phone; it exists only while that phone is sharing. */
export interface LiveLocation {
  id: string
  member_id: string
  lat: number
  lng: number
  /** When the phone last reported, in ms since 1970. */
  at: number
}

/** An extra cost on a trip (hotel, food, tickets). */
export interface TripCost {
  id: string
  trip_id: string
  label: string
  amount: number
  added_by: string
}

export interface NightOption {
  id: string
  slot_date: string
  type: 'game' | 'painting' | 'date' | 'movie'
  proposed_by: string
  activity: string
  snack: string
}

export interface NightVote {
  id: string
  option_id: string
  member_id: string
}

export interface Turn {
  id: string
  name: string
  current_member_id: string | null
  last_rotated_slot?: string | null
}

export interface Milestone {
  id: string
  week_start: string
  member_id: string
  text: string
  done: boolean
}

export interface TriviaTopic {
  id: string
  topic: string
  claimed_by: string
  author_id: string
}

export interface TriviaQuestion {
  id: string
  topic_id: string
  prompt: string
  options: string[]
  correct_index: number
}

export interface TriviaAttempt {
  id: string
  question_id: string
  member_id: string
  chosen_index: number
  correct: boolean
}

/** A stored row: always has an id, plus whatever fields its table uses. */
export type Row = { id: string } & Record<string, unknown>

/** A little cheer one partner sends the other for the day. */
export interface Cheer {
  id: string
  from_member: string
  to_member: string
  date: string // YYYY-MM-DD (Chicago)
}

export interface BillPayment {
  id: string
  bill_id: string
  month: string // YYYY-MM
  paid_on: string // YYYY-MM-DD
  member_id?: string // who ticked it off (older rows have none)
  amount?: number | null // what was really paid; empty means the bill's own amount
}

/** A monthly bill's planned amount for one month only (the bill itself stays as it is). */
export interface BillMonth {
  id: string
  bill_id: string
  month: string // YYYY-MM
  amount: number
}

/** A payday that differs from the schedule (ticked, changed, skipped), or an extra deposit (no slot). */
export interface Paycheck {
  id: string
  slot: string | null // the scheduled payday this belongs to (YYYY-MM-DD); empty for an extra deposit
  date: string // the day the money lands (or landed)
  amount?: number | null // empty means the schedule's amount
  received: boolean // ticked once the money shows in the account
  skipped?: boolean
  note?: string | null
}

export interface SavingsEntry {
  id: string
  month: string // YYYY-MM
  amount: number
  member_id?: string
  note?: string | null
}

export interface Expense {
  id: string
  date: string
  amount: number
  category: string
  note: string
  member_id: string
  kind?: 'expense' | 'income' | 'transfer' // missing means expense
  source?: 'manual' | 'bank'
  receipt_id?: string // a receipt photo kept on this phone
}

export interface Activity {
  id: string
  date: string
  member_id: string
  type: string
  minutes: number | null
}

export interface NightLog {
  id: string
  date: string
  type: string
  activity: string
  snack: string
  host_id: string
}

export interface ShoppingItem {
  id: string
  name: string
  store: string
  done: boolean
  added_by: string
}

export interface Budget {
  id: string
  category: string
  amount: number
}

export interface ChecklistItem {
  id: string
  month: string
  key: string
  done: boolean
  amount?: number | null // what was really sent; empty means the planned amount
}

export type Repeat = 'none' | 'weekly' | 'biweekly' | 'monthly' | 'yearly'

/** An event the couple adds to the calendar. Repeats are worked out when shown, so they never run out. */
export interface CalEvent {
  id: string
  title: string
  date: string // YYYY-MM-DD, first day
  time: string | null // HH:MM, or null for all day
  member: string // 'both' or a member id
  category: Bucket | 'other'
  repeat: Repeat
  repeat_until: string | null
  notes: string
  done_on: string[] // dates of repeats that were ticked off
}

export interface Flight {
  id: string
  from_name: string
  to_name: string
  from_lat?: number | null
  from_lng?: number | null
  to_lat?: number | null
  to_lng?: number | null
  depart_date: string
  return_date?: string | null
  airline?: string | null
  flight_number?: string | null
  confirmation?: string | null
  cost?: number | null
  notes?: string | null
  place_id?: string | null
}
