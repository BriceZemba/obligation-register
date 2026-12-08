// Public holidays that are not business days, for deadline arithmetic.
// EPBC approvals define a business day as "a day that is not a Saturday, a Sunday or a public
// holiday in the state or territory of the action", so each Australian state and territory has
// its own list. The dates come from the date-holidays package (code ISC, data CC-BY-SA-4.0),
// checked in test/holidays.test.mjs against the Fair Work Ombudsman list for 2026 and the GOV.UK
// bank holidays file. Only whole-day holidays of the whole region count: a part-day holiday
// ("Christmas Eve from 6 pm") or one kept in a single city or area (Royal Queensland Show,
// Royal Hobart Regatta) does not stop a business day. Region "none" means weekends only.
import Holidays from 'date-holidays';

export { REGIONS } from './regions.js';
import { REGIONS } from './regions.js';

const LIB = {
  AU: ['AU'],
  UK: ['GB', 'ENG'],
  'GB-SCT': ['GB', 'SCT'],
  'GB-NIR': ['GB', 'NIR'],
  IE: ['IE'],
  NZ: ['NZ'],
};
for (const r of Object.keys(REGIONS)) if (r.startsWith('AU-')) LIB[r] = ['AU', r.slice(3)];

// Days the package lists that the region did not keep. NSW added a Monday for an Anzac Day on a
// weekend only from 2026 (Public Holidays Order 2011, as amended); before that it did not.
function dropped(region, year, h) {
  return region === 'AU-NSW' && year < 2026 && /^Anzac Day/i.test(h.name) && h.substitute;
}

const calendars = new Map();
const cache = new Map();

export function holidays(year, region = 'AU') {
  const key = `${year}|${region}`;
  if (cache.has(key)) return cache.get(key);
  const set = new Set();
  const args = LIB[region];
  if (args) {
    if (!calendars.has(region)) calendars.set(region, new Holidays(...args));
    for (const h of calendars.get(region).getHolidays(year) || []) {
      if (h.type !== 'public') continue;
      if (h.date.slice(11, 19) !== '00:00:00') continue; // part-day holiday
      if (dropped(region, year, h)) continue;
      set.add(h.date.slice(0, 10));
    }
  }
  cache.set(key, set);
  return set;
}

const iso = (d) => d.toISOString().slice(0, 10);

export function isBusinessDay(d, region = 'AU') {
  const wd = d.getUTCDay();
  if (wd === 0 || wd === 6) return false;
  return !holidays(d.getUTCFullYear(), region).has(iso(d));
}

// Guess the region of an approval from its text or name; null when nothing points to one.
// The user can change the guess in step 1.
const STATES = [
  ['AU-NSW', /\bNSW\b|New South Wales/g],
  ['AU-QLD', /\bQld\b|\bQLD\b|Queensland/g],
  ['AU-VIC', /\bVictoria\b/g],
  ['AU-WA', /Western Australia/g],
  ['AU-SA', /South Australia/g],
  ['AU-TAS', /Tasmania/g],
  ['AU-NT', /Northern Territory/g],
  // "ACT" alone is the territory; "PLANNING ACT 1979" or "EPBC ACT" in a capitalised title is a statute.
  ['AU-ACT', /(?<![A-Z]{2,}\s)\bACT\b(?!\s+\d{4})|Australian Capital Territory|Canberra/g],
];

export function regionOf(text) {
  const s = String(text || '');
  let best = null;
  let most = 0;
  for (const [region, re] of STATES) {
    const n = (s.match(re) || []).length;
    if (n > most) [best, most] = [region, n];
  }
  if (best) return best;
  if (/\bEPBC\b/.test(s)) return 'AU';
  if (/\bEPR\s*\//.test(s)) return 'UK';
  if (/\bPPC\s*\/\s*[AB]\s*\/|Scottish Environment Protection Agency|\bSEPA\b/.test(s)) return 'GB-SCT';
  return null;
}
