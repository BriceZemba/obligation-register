// Replay of the department's 2024 compliance audit of EPBC 2017/8072 (Canberra Brickworks access
// road, ACT) against the app's deadline arithmetic. Source: Compliance Audit Report, DCCEEW,
// 27 August 2024 (public audit report of EPBC 2017/8072), pages 8-9.
// Usage, from the repository root: node evidence/audit_replay_act_2017_8072.mjs .
// For each non-compliant condition: the event date and the due date the auditor used, the date
// the work was actually done, and the due date the app computes from the condition's wording.
import { pathToFileURL } from 'node:url';
const app = (await import('node:path')).resolve(process.argv[2] || '.');
const { shiftDate } = await import(pathToFileURL(app + '/src/lib/deadline.js').href);
const { computeDueDate } = await import(pathToFileURL(app + '/src/lib/register.js').href);

const cases = [
  { cond: '2', duty: 'Submit the Offset Management Plan within 6 months of commencement', event: '2020-09-28', period: '6 months', auditorDue: '2021-03-28', done: '2021-06-01 (after an extension)' },
  { cond: '9', duty: 'Submit the Construction Compound Rehabilitation Plan within six months of commencement', event: '2020-09-28', period: '6 months', auditorDue: '2021-03-28', done: '2022-09-12' },
  { cond: '15b', duty: 'Publish each plan within 20 business days of its approval (OMP approved 24 Dec 2021)', event: '2021-12-24', period: '20 business days', auditorDue: '2022-01-27', done: '2022-02-14' },
  { cond: '14', duty: 'Provide compliance records within the timeframe of a department request (request of 7 May 2024)', event: '2024-05-07', given: '2024-05-31', auditorDue: '2024-05-31', done: '2024-07-26 (final documents; extension to 24 June)' },
  { cond: '16a', duty: 'Publish each compliance report by 30 August each year', annual: '30 August', today: '2022-01-01', auditorDue: '2022-08-30', done: 'after 30 August in 2020, 2021 and 2022' },
];

let ok = 0;
for (const c of cases) {
  let app;
  let how;
  if (c.annual) {
    app = computeDueDate({ period: c.annual }, new Date(`${c.today}T00:00:00Z`));
    how = `fixed date "${c.annual}" (next one from ${c.today})`;
  } else if (c.given) {
    app = c.given;
    how = 'deadline given in the request (start-clock dueDate)';
  } else {
    const weekendsOnly = shiftDate(c.event, c.period, 1, 'XX');
    app = shiftDate(c.event, c.period, 1, 'AU-ACT');
    how = `${c.period} after ${c.event}, ACT public holidays${weekendsOnly !== app ? ` (weekends only would give ${weekendsOnly})` : ''}`;
  }
  const match = app === c.auditorDue;
  if (match) ok += 1;
  console.log(`condition ${c.cond}: app ${app} | auditor ${c.auditorDue} | ${match ? 'SAME' : 'DIFFERENT'} | done ${c.done}\n  ${c.duty}\n  ${how}`);
}
console.log(`\n${ok} of ${cases.length} due dates identical to the auditor's.`);
