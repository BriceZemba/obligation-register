// Signs of events (src/lib/events.js), second check: Narrabri, EPBC 2019/8427, year 2025.
//
// The event search was tuned on Vickery 2025 (event_signs_check.mjs). This script measures it on a
// second approval and year of records: the operator's Annual Compliance Report 2025
// for Narrabri, Table 3, whose "Evidence / Comments" column stands in for the site's own work items
// and pages (one document per condition). The app's N/A proposals come from the extraction made in
// Forge (evidence/scoring/narrabri_pred_forge_sonnet55.json), with no event recorded and no due date.
// The approval text gives the terms it defines (for the search on defined names).
//
// It is not a clean held-out test. Its first run (results/event_signs_narrabri_baseline.txt, before
// the search went back before the period and used defined terms) was seen while those changes were
// designed, and one rule came from reading this approval's definitions: "Commence the Action or
// Commencement of the Action means ..." defines two forms of one term. The second run is
// results/event_signs_narrabri.txt.
//
// Usage, from the repository root:
//   python evidence/pdf_text.py path/to/NAR-EPBC-2019-8427-ACR-2025.pdf > acr2025.txt
//   node evidence/event_signs_narrabri_check.mjs . acr2025.txt path/to/NAR-EPBC-Approval-2019-8427.pdf
// (The report is read with pypdf: the JavaScript PDF reader splits the rows of its Table 3.)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const app = path.resolve(process.argv[2] || '.');
const [reportTxt, approvalPdf] = process.argv.slice(3);
if (!reportTxt) throw new Error('give the path of the operator report text (evidence/pdf_text.py)');
const require = createRequire(app + '/package.json');
const { extractText, getDocumentProxy } = await import(pathToFileURL(require.resolve('unpdf')).href);
const { buildRows } = await import(pathToFileURL(app + '/src/lib/compliance.js').href);
const events = await import(pathToFileURL(app + '/src/lib/events.js').href);
const pdfText = async (f) => (await extractText(await getDocumentProxy(new Uint8Array(readFileSync(f))), { mergePages: true })).text;

// 1. Operator table: per condition, its status and comment.
// "Not" and "Applicable" are often printed on two lines of the status column.
const text = readFileSync(reportTxt, 'utf8').replace(/\bNot[ \t]*\r?\n[ \t]*(Applicable|Triggered)\b/gi, 'Not $1');
const lines = text.slice(text.indexOf('TABLE 3: COMPLIANCE WITH CONDITIONS')).split('\n').map((s) => s.trim());
const operator = {};
const comments = {};
let cur = null;
let last = 0;
const STATUS = /\b(Compliant|Non-compliant|Not applicable|Not triggered)\s*$/i;
const STATUS_FIRST = /^(Compliant|Non-compliant|Not applicable|Not triggered)\s+(.+)$/i;
for (const l of lines) {
  // A row starts with its reference ("12", "12a" or "2a In taking..."), in sequence.
  const ref = l.match(/^(\d{1,2})[a-z]?(\s+\S.*)?$/);
  if (ref && Number(ref[1]) >= last && Number(ref[1]) <= last + 2) {
    last = Number(ref[1]);
    cur = { c: last, status: null };
  }
  if (!cur) continue;
  if (!cur.status) {
    // The status ends the condition's text, or starts the comment ("Compliant Monitoring data has...").
    const s = l.match(STATUS) || l.match(STATUS_FIRST);
    if (s) {
      cur.status = s[1];
      if (!operator[cur.c] || operator[cur.c] === 'Compliant') operator[cur.c] = s[1];
      if (s[2]) comments[cur.c] = `${comments[cur.c] || ''} ${s[2]}`;
    }
    continue;
  }
  if (/^(Condition|Number \/|Reference|Status Evidence|\d{4} Annual Compliance Report|NARRABRI UNDERGROUND|Page \d+)/.test(l)) continue;
  comments[cur.c] = `${comments[cur.c] || ''} ${l}`;
}
const docs = Object.entries(comments);

// 2. The app's N/A proposals, from the Forge extraction.
const pred = JSON.parse(readFileSync(path.join(app, 'evidence/scoring/narrabri_pred_forge_sonnet55.json'), 'utf8'));
const issues = pred.map((p, i) => ({ key: `N-${i}`, statusCategory: 'new', due: null, attachments: [], links: 0, comments: 0, o: { condition: p.ref, sub: p.sub, action: p.action, timing: p.timing, conditional: p.conditional } }));
const appNA = {};
for (const r of buildRows(issues, '2025-12-31')) {
  const c = Number(String(r.condition).match(/^\d+/)[0]);
  appNA[c] = (appNA[c] ?? true) && r.status === 'notTriggered';
}

// 3. Search terms per condition (with the approval's defined terms when the app reads them).
const defined = approvalPdf && events.definedTerms ? events.definedTerms(await pdfText(approvalPdf)) : undefined;
const triggers = {};
for (const p of pred) if (p.trigger_event) (triggers[Number(p.ref)] ||= new Set()).add(p.trigger_event);
const na = Object.keys(appNA).map(Number).filter((c) => appNA[c] && operator[c]).sort((a, b) => a - b);
const happened = na.filter((c) => operator[c] === 'Compliant');
const notHappened = na.filter((c) => operator[c] !== 'Compliant');
const signs = {};
const unsearchable = [];
for (const c of na) {
  const terms = [...(triggers[c] || [])].map((t) => events.eventTerms(t, defined)).filter(Boolean);
  if (!terms.length) unsearchable.push(c);
  signs[c] = docs.filter(([, d]) => terms.some((t) => events.matches(t, d))).map(([n]) => Number(n));
}
const flagged = (list) => list.filter((c) => signs[c].length);
console.log(`Narrabri 2025 (second approval; its first run was seen while tuning): the draft proposes N/A for ${na.length} conditions; the operator reports ${happened.length} of them Compliant (the event happened) and ${notHappened.length} otherwise.`);
console.log(`Documents of the period: ${docs.length} operator comments (one per condition).`);
console.log(`Event happened: a sign is shown for ${flagged(happened).length} of ${happened.length} [${flagged(happened).join(', ')}]`);
console.log(`  no sign: [${happened.filter((c) => !signs[c].length).join(', ')}]`);
console.log(`Event did not happen: a sign is shown for ${flagged(notHappened).length} of ${notHappened.length} [${flagged(notHappened).join(', ')}]`);
console.log(`Conditions whose triggers give no search terms: [${unsearchable.join(', ')}]`);
for (const c of na) console.log(`  condition ${c} (${operator[c]}): triggers ${JSON.stringify([...(triggers[c] || [])])}; signs in the comments of conditions [${signs[c].join(', ')}]`);
