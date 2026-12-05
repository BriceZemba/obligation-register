// Deadline arithmetic check. Usage, from the repository root: node evidence/deadline_check.mjs .
import { pathToFileURL } from 'node:url';
const { shiftDate, parsePeriod } = await import(pathToFileURL(process.argv[2] + '/src/lib/deadline.js').href);
const cases = [
  ['2026-12-04', '5 business days', 1, '2026-12-11'], // Fri + 5 business days = next Fri
  ['2026-12-07', '2 business days', 1, '2026-12-09'],
  ['2026-12-05', '1 business days', 1, '2026-12-07'], // Sat -> Mon
  ['2026-12-01', '3 months', 1, '2027-03-01'],
  ['2026-12-01', '10 days', 1, '2026-12-11'],
  ['2027-01-15', '60 business days', -1, null],
  ['2026-12-01', 'annual', 1, null],
];
for (const [d, p, s, want] of cases) console.log(d, p, s, '->', shiftDate(d, p, s), want === null ? '' : want === shiftDate(d, p, s) ? 'OK' : `EXPECTED ${want}`);
console.log(parsePeriod('2 weeks'), parsePeriod('1 year'));
