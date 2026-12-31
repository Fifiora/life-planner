import type { Bill, BillMonth } from '../types'

/** A monthly bill that was paid off applies up to and including its end month, and not after. */
export const appliesIn = (b: Bill, month: string) => !(b.kind === 'recurring' && b.end_month && month > b.end_month)

/**
 * The bills as they stand in `month`: monthly bills that had ended are left out, and a monthly bill with its own
 * amount saved for that month uses it. Never alters the stored bills.
 */
export function effectiveBills(bills: Bill[], overrides: BillMonth[], month: string): Bill[] {
  const live = bills.some((b) => !appliesIn(b, month)) ? bills.filter((b) => appliesIn(b, month)) : bills
  const mine = overrides.filter((o) => o.month === month)
  if (mine.length === 0) return live
  const byBill = new Map(mine.map((o) => [o.bill_id, o.amount]))
  return live.map((b) => (b.kind === 'recurring' && byBill.has(b.id) ? { ...b, amount: byBill.get(b.id) as number } : b))
}
