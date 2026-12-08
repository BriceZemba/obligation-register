// Draft compliance table: statuses proposed from Jira data, never a declaration.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obligationStatus, buildRows, toConfirm, summarise, refNumber, pageStorage } from '../src/lib/compliance.js';

const issue = (over = {}) => ({ key: 'ENV-1', summary: 's', statusCategory: 'new', statusName: 'To Do', due: null, attachments: [], links: 0, comments: 0, o: { condition: '1', timing: 'ongoing', conditional: 'no' }, ...over });
const end = '2025-12-31';
const today = '2026-01-15';

test('done with evidence is compliant; done without evidence is flagged', () => {
  assert.equal(obligationStatus(issue({ statusCategory: 'done', attachments: ['report.pdf'] }), end, today), 'compliant');
  assert.equal(obligationStatus(issue({ statusCategory: 'done', comments: 2 }), end, today), 'compliant');
  assert.equal(obligationStatus(issue({ statusCategory: 'done' }), end, today), 'doneNoEvidence');
});

test('a due date passed inside the period is overdue; after the period it is not', () => {
  assert.equal(obligationStatus(issue({ due: '2025-06-30' }), end, today), 'overdue');
  assert.equal(obligationStatus(issue({ due: '2026-01-10' }), end, today), 'evidence');
});

test('an event-driven duty with no clock started is N/A; once started it needs evidence', () => {
  const ev = { condition: '29', timing: 'after_event', conditional: 'yes', trigger: 'an incident' };
  assert.equal(obligationStatus(issue({ o: ev }), end, today), 'notTriggered');
  assert.equal(obligationStatus(issue({ o: { ...ev, clock: { event: '2025-05-01' } } }), end, today), 'evidence');
});

test('condition refs sort as numbers within each numbering scheme', () => {
  const order = (refs) => [...refs].sort((a, b) => refNumber(a) - refNumber(b));
  assert.deepEqual(order(['10', '2a', '25 (second)', '2', '25', '1']), ['1', '2', '2a', '10', '25', '25 (second)']);
  assert.deepEqual(order(['2.10.1', '1.1.2', '2.3.1']), ['1.1.2', '2.3.1', '2.10.1']);
  assert.deepEqual(order(['S3-12', 'S3-2', 'S2-5']), ['S2-5', 'S3-2', 'S3-12']);
});

test('one row per condition, with the worst status of its obligations', () => {
  const rows = buildRows(
    [
      issue({ key: 'ENV-2', statusCategory: 'done', attachments: ['a.pdf'], o: { condition: '3', timing: 'ongoing' } }),
      issue({ key: 'ENV-3', due: '2025-03-31', o: { condition: '3', timing: 'periodic' } }),
      issue({ key: 'ENV-4', o: { condition: '1', timing: 'after_event', trigger: 'commencement' } }),
    ],
    end
  );
  assert.deepEqual(rows.map((r) => [r.condition, r.status]), [['1', 'notTriggered'], ['3', 'overdue']]);
  assert.deepEqual(summarise(rows), { notTriggered: 1, overdue: 1 });
  assert.deepEqual(toConfirm(rows), [{ condition: '1', events: ['commencement'], signs: [] }]);
});

test('the Confluence page escapes text and says it is a draft', () => {
  const rows = buildRows([issue({ o: { condition: '1', timing: 'ongoing', quote: 'limit <5 mg/L & report' } })], end);
  const html = pageStorage({ approval: { name: 'Test <mine>' }, periodStart: '2025-01-01', periodEnd: end, rows, site: 'https://x.atlassian.net', generatedAt: today });
  assert.match(html, /limit &lt;5 mg\/L &amp; report/);
  assert.match(html, /Test &lt;mine&gt;/);
  assert.match(html, /not a declaration of compliance/);
});

test('a sign of the event is shown on the N/A row, as a hint to check, and one from before the period says so', () => {
  const rows = buildRows([issue({ key: 'ENV-9', o: { condition: '6', timing: 'after_event', trigger: 'approval of the Water Management Plan' } })], end);
  rows[0].signs = [
    { source: 'Jira', key: 'OPS-4', title: 'WMP <rev 2> approved', date: '2025-08-21', before: false },
    { source: 'Confluence', title: 'WMP rev 1 approved', date: '2024-03-02', before: true },
  ];
  assert.deepEqual(toConfirm(rows)[0].signs.map((s) => s.key || s.title), ['OPS-4', 'WMP rev 1 approved']);
  const html = pageStorage({ approval: { name: 'V' }, periodStart: '2025-01-01', periodEnd: end, rows, site: 'https://x.atlassian.net', generatedAt: today });
  assert.match(html, /Possible sign of the event:.*OPS-4.*WMP &lt;rev 2&gt; approved.*\(2025-08-21\)/);
  assert.match(html, /WMP rev 1 approved.*\(Confluence, 2024-03-02, before the period\)/);
  assert.match(html, /work items or pages mention the event/);
});
