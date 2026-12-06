// Deadline arithmetic for event-driven obligations. Pure functions.
// Business days skip Saturdays, Sundays and the public holidays of the region (see holidays.js).

import { isBusinessDay } from './holidays.js';

const UNIT = /^(\d+)\s*(business days?|working days?|days?|weeks?|months?|years?)$/i;

export function parsePeriod(period) {
  const m = String(period || '').trim().match(UNIT);
  if (!m) return null;
  const n = Number(m[1]);
  const u = m[2].toLowerCase();
  if (u.startsWith('business') || u.startsWith('working')) return { n, unit: 'business' };
  if (u.startsWith('day')) return { n, unit: 'day' };
  if (u.startsWith('week')) return { n: n * 7, unit: 'day' };
  if (u.startsWith('month')) return { n, unit: 'month' };
  return { n: n * 12, unit: 'month' };
}

const iso = (d) => d.toISOString().slice(0, 10);

// sign = +1 for "within N after the event", -1 for "N before the event".
export function shiftDate(eventDate, period, sign = 1, region = 'AU') {
  const p = parsePeriod(period);
  if (!p) return null;
  const d = new Date(`${eventDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  if (p.unit === 'day') d.setUTCDate(d.getUTCDate() + sign * p.n);
  else if (p.unit === 'month') {
    // "1 month" after 31 January is 28 (or 29) February, not 3 March: keep the day, capped at the month's last day.
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + sign * p.n);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  }
  else {
    let left = p.n;
    while (left > 0) {
      d.setUTCDate(d.getUTCDate() + sign);
      if (isBusinessDay(d, region)) left -= 1;
    }
  }
  return iso(d);
}
