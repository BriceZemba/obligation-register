// UK bank holidays: the app's computed list against the official GOV.UK list (England and Wales).
// The app computes bank holidays from rules (Easter, first and last Mondays, substitute days) plus the
// days moved by proclamation; this compares every year the official list covers, in both directions.
//
// Input: evidence/data/govuk-bank-holidays.json, downloaded from https://www.gov.uk/bank-holidays.json
// (Open Government Licence v3.0).
//
// Usage, from the repository root:
//   node evidence/uk_holidays_check.mjs .
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const app = path.resolve(process.argv[2] || '.');
const { holidays } = await import(pathToFileURL(path.join(app, 'src/lib/holidays.js')).href);
const official = JSON.parse(readFileSync(path.join(app, 'evidence/data/govuk-bank-holidays.json'), 'utf8'))['england-and-wales'].events;
const years = [...new Set(official.map((e) => Number(e.date.slice(0, 4))))].sort();
const want = new Set(official.map((e) => e.date));
const got = new Set(years.flatMap((y) => [...holidays(y, 'UK')]));
const missing = [...want].filter((d) => !got.has(d));
// Christmas or Boxing Day on a weekend is kept with its substitute Monday; a weekend is never a business
// day anyway, so only weekdays count for the deadline arithmetic.
const weekday = (d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
const extra = [...got].filter((d) => !want.has(d) && weekday(d));
const extraWeekend = [...got].filter((d) => !want.has(d) && !weekday(d));
console.log(`England and Wales bank holidays, ${years[0]} to ${years[years.length - 1]}: ${want.size} in the GOV.UK list`);
console.log(`Computed by the app and in the official list: ${want.size - missing.length} of ${want.size}`);
console.log(`In the official list, not computed: ${missing.length} [${missing.join(', ')}]`);
console.log(`Computed, not in the official list, on a weekday: ${extra.length} [${extra.join(', ')}]`);
console.log(`Computed, not in the official list, on a weekend (no effect on business days): ${extraWeekend.length}`);
