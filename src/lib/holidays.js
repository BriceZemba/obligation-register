// Public holidays that are not business days, for deadline arithmetic. Pure functions.
// EPBC approvals define a business day as a day that is not a Saturday, Sunday or public holiday
// in the State or Territory of the action. Built in: national holidays (region "AU") and the
// extra holidays of New South Wales ("AU-NSW") and the Australian Capital Territory ("AU-ACT").
// Other regions fall back to weekends only, and the app says so.

const iso = (d) => d.toISOString().slice(0, 10);
const day = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

// n-th Monday of a month (n = 1, 2...).
function nthMonday(y, m, n) {
  const first = day(y, m, 1);
  const offset = (8 - first.getUTCDay()) % 7; // days to the first Monday
  return addDays(first, offset + 7 * (n - 1));
}

// First Monday on or after a date.
function mondayOnOrAfter(d) {
  return addDays(d, (8 - d.getUTCDay()) % 7);
}

// Gregorian Easter Sunday (anonymous algorithm).
function easter(y) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const dd = ((h + l - 7 * m + 114) % 31) + 1;
  return day(y, month, dd);
}

// A holiday on a weekend moves to the next Monday.
function observed(d) {
  const wd = d.getUTCDay();
  return wd === 6 ? addDays(d, 2) : wd === 0 ? addDays(d, 1) : d;
}

export const REGIONS = { AU: 'Australia (national holidays only; state holidays not included)','AU-NSW': 'New South Wales', 'AU-ACT': 'Australian Capital Territory' };

const cache = new Map();

export function holidays(year, region = 'AU') {
  const key = `${year}|${region}`;
  if (cache.has(key)) return cache.get(key);
  const set = new Set();
  if (!String(region).startsWith('AU')) {
    cache.set(key, set);
    return set;
  }
  const add = (d) => set.add(iso(d));
  // National.
  add(day(year, 1, 1));
  add(observed(day(year, 1, 1)));
  add(day(year, 1, 26));
  add(observed(day(year, 1, 26)));
  const e = easter(year);
  add(addDays(e, -2)); // Good Friday
  add(addDays(e, 1)); // Easter Monday
  add(day(year, 4, 25)); // Anzac Day
  // Christmas and Boxing Day with their substitute days.
  const xmas = day(year, 12, 25);
  const wd = xmas.getUTCDay();
  add(xmas);
  add(day(year, 12, 26));
  if (wd === 6) {
    // Sat: Christmas on Mon 27, Boxing Day (Sunday) on Tue 28
    add(day(year, 12, 27));
    add(day(year, 12, 28));
  }
  if (wd === 0) add(day(year, 12, 27)); // Sun: Boxing Mon 26, Christmas Tue 27
  if (wd === 5) add(day(year, 12, 28)); // Fri: Boxing Sat, Mon 28
  if (year === 2022) add(day(2022, 9, 22)); // National Day of Mourning
  // States and territories.
  if (region === 'AU-NSW' || region === 'AU-ACT') {
    add(nthMonday(year, 6, 2)); // King's (Queen's) Birthday
    add(nthMonday(year, 10, 1)); // Labour Day
  }
  if (region === 'AU-ACT') {
    add(nthMonday(year, 3, 2)); // Canberra Day
    if (year >= 2018) add(mondayOnOrAfter(day(year, 5, 27))); // Reconciliation Day
    add(observed(day(year, 4, 25))); // Anzac Day on a weekend: Monday
  }
  cache.set(key, set);
  return set;
}

export function isBusinessDay(d, region = 'AU') {
  const wd = d.getUTCDay();
  if (wd === 0 || wd === 6) return false;
  return !holidays(d.getUTCFullYear(), region).has(iso(d));
}

// Guess the region of an approval from its text or name; null when nothing points to one.
export function regionOf(text) {
  const s = String(text || '');
  // "ACT" alone is the territory; "PLANNING ACT 1979" or "EPBC ACT" in a capitalised title is a statute.
  const act = (s.match(/(?<![A-Z]{2,}\s)\bACT\b(?!\s+\d{4})|Australian Capital Territory|Canberra/g) || []).length;
  const nsw = (s.match(/\bNSW\b|New South Wales/g) || []).length;
  if (act > nsw) return 'AU-ACT';
  if (nsw > 0) return 'AU-NSW';
  if (/\bEPBC\b/.test(s)) return 'AU';
  if (/\bEPR\s*\//.test(s)) return 'UK';
  return null;
}
