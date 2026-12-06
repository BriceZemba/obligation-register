// Vickery (EPBC 2016/7649): the app's draft compliance table against the operator's own published table.
//
// The operator's EPBC Compliance Report 2026 (Table A-1) gives one status per condition for the
// period 1 Jan to 31 Dec 2025: "Compliant" or "Not applicable". The app proposes, for each
// condition, "Not triggered (N/A)" when every obligation of that condition waits for an event
// that has not been recorded in Jira, and otherwise asks for evidence.
//
// Two checks:
//   1. Coverage: every condition of the operator's table has at least one work item in the register.
//   2. N/A proposals: how often the app's N/A proposal matches the operator's "Not applicable".
//
// Inputs: the register as read back from Jira (evidence/data/vickery_register_env.csv, 62 work
// items, all open, no clock started) and the operator's report PDF (public, see SOURCES.md).
// The status logic is imported from the app itself (src/lib/compliance.js).
//
// Usage, from the repository root:
//   node evidence/vickery_operator_check.mjs . path/to/VIC-EPBC-Compliance-Report-2026.pdf
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const app = path.resolve(process.argv[2] || '.');
const reportPdf = process.argv[3];
if (!reportPdf) throw new Error('give the path of the operator report PDF');
const require = createRequire(app + '/package.json');
const { extractText, getDocumentProxy } = await import(pathToFileURL(require.resolve('unpdf')).href);
const { buildRows } = await import(pathToFileURL(app + '/src/lib/compliance.js').href);

// 1. Operator table: condition number lines ("1." or "8") in order, then the first status after each.
const pdf = await getDocumentProxy(new Uint8Array(readFileSync(reportPdf)));
const { text } = await extractText(pdf, { mergePages: true });
// Each condition starts a line with its number ("2." or "8"); its status is the first
// "Compliant", "Non-compliant" or "Not applicable" (capitalised) after that point.
const table = text.slice(text.indexOf('Table A-1'));
const starts = [];
for (const m of table.matchAll(/(?:^|\n)(\d{1,2})\.?\s+[A-Z]/g)) {
  if (Number(m[1]) === starts.length + 1) starts.push(m.index);
}
const operator = {};
starts.forEach((at, i) => {
  const segment = table.slice(at, starts[i + 1] ?? table.length);
  const s = segment.match(/\b(Compliant|Non-compliant|Not applicable)\b/);
  if (s) operator[i + 1] = s[1];
});

// 2. Register as read back from Jira.
const csv = readFileSync(path.join(app, 'evidence/data/vickery_register_env.csv'), 'utf8').trim().split(/\r?\n/).slice(1); // Windows checkouts may add \r
const issues = csv.map((line) => {
  const [key, item, action, timing, onlyIf, due] = line.split(',');
  const condition = item.match(/^\d+/)[0];
  return {
    key,
    statusCategory: 'new',
    due: due || null,
    attachments: [],
    links: 0,
    comments: 0,
    o: { condition, sub: item.slice(condition.length), action, timing, conditional: onlyIf === 'Y' ? 'yes' : 'no' },
  };
});
const rows = buildRows(issues, '2025-12-31');
const appNA = {};
for (const r of rows) {
  const c = Number(String(r.condition).match(/^\d+/)[0]);
  appNA[c] = (appNA[c] ?? true) && r.status === 'notTriggered';
}

// 3. Compare.
const conds = Object.keys(operator).map(Number).sort((a, b) => a - b);
const covered = conds.filter((c) => c in appNA);
const tally = { bothNA: [], bothApplicable: [], appNAoperatorCompliant: [], appApplicableOperatorNA: [] };
for (const c of conds) {
  const opNA = operator[c] === 'Not applicable';
  if (opNA && appNA[c]) tally.bothNA.push(c);
  else if (!opNA && !appNA[c]) tally.bothApplicable.push(c);
  else if (appNA[c]) tally.appNAoperatorCompliant.push(c);
  else tally.appApplicableOperatorNA.push(c);
}
const opCounts = conds.reduce((m, c) => ({ ...m, [operator[c]]: (m[operator[c]] || 0) + 1 }), {});
console.log(`Operator table (EPBC 2016/7649, period 2025): ${conds.length} conditions; ${Object.entries(opCounts).map(([k, v]) => `${v} ${k}`).join(', ')}`);
console.log(`Coverage: ${covered.length} of ${conds.length} conditions have work items in the register (${issues.length} work items)`);
const agree = tally.bothNA.length + tally.bothApplicable.length;
console.log(`N/A proposal agrees with the operator on ${agree} of ${conds.length} conditions`);
console.log(`  both N/A: ${tally.bothNA.length} [${tally.bothNA.join(', ')}]`);
console.log(`  both applicable: ${tally.bothApplicable.length} [${tally.bothApplicable.join(', ')}]`);
console.log(`  app N/A, operator Compliant (event happened, in the period or before it; the app only knows once a clock is started): ${tally.appNAoperatorCompliant.length} [${tally.appNAoperatorCompliant.join(', ')}]`);
console.log(`  app asks for evidence, operator Not applicable: ${tally.appApplicableOperatorNA.length} [${tally.appApplicableOperatorNA.join(', ')}]`);
const opNA = tally.bothNA.length + tally.appApplicableOperatorNA.length;
console.log(`Of the ${opNA} conditions the operator marked Not applicable, the app proposed N/A for ${tally.bothNA.length}.`);
