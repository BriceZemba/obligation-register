// Signs of events (src/lib/events.js) measured on a real year of records: Vickery, EPBC 2016/7649.
//
// The draft compliance table proposes "Not triggered (N/A)" for a condition whose obligations all wait
// for an event that nobody recorded in Jira. On Vickery 2025 that was right for 13 conditions and wrong
// for 10 (the operator reports them Compliant: the event did happen). See vickery_operator_check.mjs.
//
// The app searches the site's work items and Confluence pages up to the end of the period for each
// event and shows what it finds as signs to check. This script measures the search terms on the
// operator's own record: the "Comments" column of its EPBC compliance report for 2025 (Table A-1), one
// document per condition, kept when it mentions a year from 2022 to 2025, the app's look-back of three
// years before the period (an event of an earlier year, such as credits retired in 2024, still started
// its clock). A condition gets a sign when any document matches
// the terms of any of its triggers (the same terms the app sends to Jira and CQL), built with the terms
// the approval defines when its PDF is given.
// First run (search terms fixed before it, documents of 2025 only, no defined terms):
// results/event_signs_vickery_baseline.txt. The three changes since were designed on its misses.
//
// Inputs: evidence/data/vickery_triggers_env.csv (triggers as read back from Jira),
// evidence/data/vickery_register_env.csv (register), the operator report PDF (public, see SOURCES.md).
//
// Usage, from the repository root:
//   node evidence/event_signs_check.mjs . path/to/VIC-EPBC-Compliance-Report-2026.pdf path/to/EPBC-2016-7649-approval.pdf
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const app = path.resolve(process.argv[2] || '.');
const [reportPdf, approvalPdf] = process.argv.slice(3);
if (!reportPdf) throw new Error('give the path of the operator report PDF');
const require = createRequire(app + '/package.json');
const { extractText, getDocumentProxy } = await import(pathToFileURL(require.resolve('unpdf')).href);
const { buildRows } = await import(pathToFileURL(app + '/src/lib/compliance.js').href);
const { eventTerms, matches, definedTerms } = await import(pathToFileURL(app + '/src/lib/events.js').href);
const pdfText = async (f) => (await extractText(await getDocumentProxy(new Uint8Array(readFileSync(f))), { mergePages: true })).text;

// 1. Operator table: per condition, its status and its comment (the text after the status).
const text = await pdfText(reportPdf);
const table = text.slice(text.indexOf('Table A-1'));
const starts = [];
for (const m of table.matchAll(/(?:^|\n)(\d{1,2})\.?\s+[A-Z]/g)) {
  if (Number(m[1]) === starts.length + 1) starts.push(m.index);
}
const operator = {};
const comments = {};
starts.forEach((at, i) => {
  const segment = table.slice(at, starts[i + 1] ?? table.length);
  const s = segment.match(/\b(Compliant|Non-compliant|Not applicable)\b/);
  if (!s) return;
  operator[i + 1] = s[1];
  comments[i + 1] = segment.slice(s.index + s[0].length).replace(/\s+/g, ' ').trim();
});
const docs = Object.entries(comments).filter(([, c]) => /\b202[2-5]\b/.test(c));

// 2. The app's N/A proposals, as in vickery_operator_check.mjs.
const lines = (f) => readFileSync(path.join(app, 'evidence/data', f), 'utf8').trim().split(/\r?\n/).slice(1);
const issues = lines('vickery_register_env.csv').map((line) => {
  const [key, item, action, timing, onlyIf, due] = line.split(',');
  const condition = item.match(/^\d+/)[0];
  return { key, statusCategory: 'new', due: due || null, attachments: [], links: 0, comments: 0, o: { condition, sub: item.slice(condition.length), action, timing, conditional: onlyIf === 'Y' ? 'yes' : 'no' } };
});
const appNA = {};
for (const r of buildRows(issues, '2025-12-31')) {
  const c = Number(String(r.condition).match(/^\d+/)[0]);
  appNA[c] = (appNA[c] ?? true) && r.status === 'notTriggered';
}

// 3. Triggers per condition, and the documents that match them.
const triggers = {};
for (const line of lines('vickery_triggers_env.csv')) {
  const [, item, , , trigger] = line.split(',');
  (triggers[Number(item.match(/^\d+/)[0])] ||= new Set()).add(trigger);
}
const na = Object.keys(appNA).map(Number).filter((c) => appNA[c] && operator[c]).sort((a, b) => a - b);
const happened = na.filter((c) => operator[c] === 'Compliant');
const notHappened = na.filter((c) => operator[c] === 'Not applicable');
const defined = approvalPdf ? definedTerms(await pdfText(approvalPdf)) : [];
const signs = {};
const unsearchable = [];
for (const c of na) {
  const terms = [...(triggers[c] || [])].map((t) => eventTerms(t, defined)).filter(Boolean);
  if (!terms.length) unsearchable.push(c);
  signs[c] = docs.filter(([, d]) => terms.some((t) => matches(t, d))).map(([n]) => Number(n));
}
const flagged = (list) => list.filter((c) => signs[c].length);
console.log(`Vickery 2025: the draft proposes N/A for ${na.length} conditions; the operator reports ${happened.length} of them Compliant (the event happened) and ${notHappened.length} Not applicable.`);
console.log(`Documents: ${docs.length} operator comments that mention a year from 2022 to 2025 (of ${Object.keys(comments).length}). Defined terms read from the approval: ${defined.length}.`);
console.log(`Event happened: a sign is shown for ${flagged(happened).length} of ${happened.length} [${flagged(happened).join(', ')}]`);
console.log(`  no sign: [${happened.filter((c) => !signs[c].length).join(', ')}]`);
console.log(`Event did not happen: a sign is shown for ${flagged(notHappened).length} of ${notHappened.length} [${flagged(notHappened).join(', ')}] (to be dismissed by the user)`);
console.log(`Conditions whose triggers give no search terms: [${unsearchable.join(', ')}]`);
for (const c of na) console.log(`  condition ${c} (${operator[c]}): signs in the comments of conditions [${signs[c].join(', ')}]`);
