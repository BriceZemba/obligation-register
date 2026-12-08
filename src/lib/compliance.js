// Draft of the annual compliance table, in the layout operators publish
// (Condition | Requirement | Compliance status | Evidence / comments). Pure functions.
// The draft never declares a non-compliance: it only flags rows for a human to review.

export const STATUS = {
  overdue: { rank: 5, label: 'Review: due date passed, not done', colour: 'Red' },
  evidence: { rank: 4, label: 'Evidence needed', colour: 'Yellow' },
  doneNoEvidence: { rank: 3, label: 'Done, no evidence attached', colour: 'Yellow' },
  notTriggered: { rank: 2, label: 'Not triggered in the period (N/A)', colour: 'Grey' },
  compliant: { rank: 1, label: 'Compliant (evidence linked)', colour: 'Green' },
};

// issue: { key, summary, statusCategory, statusName, resolved, due, attachments: [names], comments: n, lastComment, links: n, o: property }
export function obligationStatus(issue, periodEnd, today = new Date().toISOString().slice(0, 10)) {
  const o = issue.o || {};
  const evidence = issue.attachments.length + issue.links + (issue.comments > 0 ? 1 : 0);
  if (issue.statusCategory === 'done') return evidence > 0 ? 'compliant' : 'doneNoEvidence';
  // Overdue only when the due date is already behind us and inside the reporting period.
  if (issue.due && issue.due < today && issue.due <= periodEnd) return 'overdue';
  const eventDriven = o.conditional === 'yes' || ['after_event', 'before_event', 'on_request'].includes(o.timing);
  if (eventDriven && !o.clock) return 'notTriggered';
  return 'evidence';
}

const rowKey = (o) => (o.action === 'limit' && o.sub ? `${o.condition}${o.sub}` : `${o.condition}`);
// Sort number of a condition ref: "19", "2a", "2.3.1", "S3-12", "25 (second)", "p3.1".
export const refNumber = (k) => {
  const s = String(k);
  const parts = (s.match(/\d+/g) || []).map(Number);
  if (!parts.length) return Number.MAX_SAFE_INTEGER;
  const letter = s.toLowerCase().match(/^\d+([a-z])$/); // "34a" (sub-condition) or "34A" (inserted condition)
  const second = /second/.test(s) ? 0.5 : 0;
  // Up to three numeric levels (schedule, condition, sub-condition), then a lettered limit.
  return parts.slice(0, 3).reduce((acc, n, i) => acc + n * 1000 ** (2 - i), 0) + (letter ? (letter[1].charCodeAt(0) - 96) / 100 : 0) + second;
};

export function buildRows(issues, periodEnd) {
  const rows = new Map();
  for (const i of issues) {
    const k = rowKey(i.o);
    if (!rows.has(k)) rows.set(k, { condition: k, page: i.o.page, items: [] });
    rows.get(k).items.push({ ...i, status: obligationStatus(i, periodEnd) });
  }
  return [...rows.values()]
    .map((r) => {
      const worst = r.items.reduce((w, it) => (STATUS[it.status].rank > STATUS[w].rank ? it.status : w), 'compliant');
      return { ...r, status: worst };
    })
    .sort((a, b) => refNumber(a.condition) - refNumber(b.condition));
}

// Rows proposed N/A only because no event is recorded in Jira, with the events to check.
export function toConfirm(rows) {
  return rows
    .filter((r) => r.status === 'notTriggered')
    .map((r) => ({ condition: r.condition, events: [...new Set(r.items.map((it) => it.o.trigger).filter(Boolean))], signs: r.signs || [] }));
}

export function summarise(rows) {
  const counts = {};
  for (const r of rows) counts[r.status] = (counts[r.status] || 0) + 1;
  return counts;
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lozenge = (status) => `<ac:structured-macro ac:name="status"><ac:parameter ac:name="colour">${STATUS[status].colour}</ac:parameter><ac:parameter ac:name="title">${esc(STATUS[status].label)}</ac:parameter></ac:structured-macro>`;

function evidenceCell(row, site, periodStart, periodEnd) {
  const items = row.items
    .map((it) => {
      const bits = [];
      bits.push(`<a href="${esc(site)}/browse/${esc(it.key)}">${esc(it.key)}</a> ${esc(it.statusName)}${it.resolved ? ` (${esc(it.resolved.slice(0, 10))})` : ''}${it.due ? `, due ${esc(it.due)}` : ''}`);
      if (it.attachments.length) bits.push(`files: ${esc(it.attachments.slice(0, 3).join(', '))}${it.attachments.length > 3 ? ` +${it.attachments.length - 3}` : ''}`);
      if (it.links) bits.push(`${it.links} linked item${it.links > 1 ? 's' : ''}`);
      if (it.lastComment) bits.push(`“${esc(it.lastComment.slice(0, 160))}”`);
      return `<p>${bits.join('<br/>')}</p>`;
    })
    .join('');
  if (row.status !== 'notTriggered') return items;
  const events = [...new Set(row.items.map((it) => it.o.trigger).filter(Boolean))];
  const signs = (row.signs || [])
    .map((x) => (x.source === 'Jira' ? `<a href="${esc(site)}/browse/${esc(x.key)}">${esc(x.key)}</a> “${esc(x.title)}” (${esc(x.date)}${x.before ? ', before the period' : ''})` : `${x.url ? `<a href="${esc(x.url)}">${esc(x.title)}</a>` : `“${esc(x.title)}”`} (Confluence, ${esc(x.date)}${x.before ? ', before the period' : ''})`))
    .join('; ');
  const sign = signs ? `<p><strong>Possible sign of the event:</strong> ${signs}. Check it: if the event happened, start the clock on the work item and draft again.</p>` : '';
  return `${items}${sign}<p><em>No event recorded in Jira${events.length ? ` (starts when: ${esc(events.join('; '))})` : ''}. Confirm it did not happen between ${esc(periodStart)} and ${esc(periodEnd)}. If it did, start the clock on the work item and add the evidence.</em></p>`;
}

function requirementCell(row) {
  const seen = new Set();
  return row.items
    .map((it) => it.o.quote || it.summary)
    .filter((q) => (seen.has(q) ? false : seen.add(q)))
    .map((q) => `<p>${esc(q)}</p>`)
    .join('');
}

export function pageStorage({ approval, periodStart, periodEnd, rows, site, generatedAt }) {
  const counts = summarise(rows);
  const summary = Object.keys(STATUS)
    .filter((s) => counts[s])
    .map((s) => `<li>${lozenge(s)} ${counts[s]} row${counts[s] > 1 ? 's' : ''}</li>`)
    .join('');
  const body = rows
    .map(
      (r) =>
        `<tr><td><p><strong>${esc(r.condition)}</strong></p>${r.page ? `<p>p. ${esc(r.page)}</p>` : ''}</td><td>${requirementCell(r)}</td><td>${lozenge(r.status)}</td><td>${evidenceCell(r, site, periodStart, periodEnd)}</td></tr>`
    )
    .join('');
  return [
    `<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Draft generated from the Jira obligation register on ${esc(generatedAt)}. Statuses are proposals from Jira data (work item status, attachments, links, comments); they are not a declaration of compliance. Review every row against the evidence before publishing.${counts.notTriggered ? ` ${counts.notTriggered} row${counts.notTriggered > 1 ? 's are' : ' is'} N/A only because no event is recorded in Jira: confirm that each event did not happen in the period.${rows.some((r) => r.signs?.length) ? ` For ${rows.filter((r) => r.signs?.length).length} of them, work items or pages mention the event: start with those.` : ''}` : ''}</p></ac:rich-text-body></ac:structured-macro>`,
    `<p><strong>Approval:</strong> ${esc(approval.name)}<br/><strong>Reporting period:</strong> ${esc(periodStart)} to ${esc(periodEnd)}<br/><strong>Rows:</strong> ${rows.length} (one per condition; numeric limits one per lettered limit)</p>`,
    `<ul>${summary}</ul>`,
    `<table><tbody><tr><th><p>Condition</p></th><th><p>Requirement</p></th><th><p>Compliance status (draft)</p></th><th><p>Evidence / comments</p></th></tr>${body}</tbody></table>`,
  ].join('');
}
