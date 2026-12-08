// Build Jira work items for obligations. Pure functions, no API calls.
import { regionOf } from './holidays.js';
import { TIMING_LABEL, changedParts } from './edit.js';
import { whenText } from './when.js';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// A due date is only set when the approval fixes a calendar date (e.g. "end of March" each year).
// Event-driven duties ("within 5 business days of ...") have no date until the event happens.
export function computeDueDate(item, today = new Date()) {
  const period = (item.period || '').toLowerCase();
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  // A one-off date with its year ("by 30 June 2021", "June 30, 2021"): that exact date, even if past.
  const once = period.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]+),?\s+(\d{4})\b/) || period.match(/\b([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (once) {
    const [d, name] = /^\d/.test(once[1]) ? [Number(once[1]), once[2]] : [Number(once[2]), once[1]];
    const mon = MONTHS.indexOf(name);
    const y = Number(once[3]);
    const at = new Date(Date.UTC(y, mon, d));
    if (mon >= 0 && d >= 1 && at.getUTCMonth() === mon) return at.toISOString().slice(0, 10);
  }
  // A fixed day each year: "30 August", "by 30 August each year", "August 30", "31st of March".
  const dayMonth = [...period.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]+)\b/g)].map((m) => [Number(m[1]), m[2]]);
  const monthDay = [...period.matchAll(/\b([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?\b/g)].map((m) => [Number(m[2]), m[1]]);
  if (!/end of/.test(period)) {
    for (const [d, name] of [...dayMonth, ...monthDay]) {
      const mon = MONTHS.indexOf(name);
      if (mon < 0 || d < 1) continue;
      const at = (yy) => new Date(Date.UTC(yy, mon, d));
      if (at(2024).getUTCMonth() !== mon) continue; // "31 June" is not a date
      let y = today.getUTCFullYear();
      if (at(y).getTime() < start) y += 1;
      if (at(y).getUTCMonth() !== mon) y += 1; // 29 February outside a leap year
      return at(y).toISOString().slice(0, 10);
    }
  }
  const m = period.match(/end of (\w+)/);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]);
  if (month < 0) return null;
  let year = today.getUTCFullYear();
  const lastDay = (y) => new Date(Date.UTC(y, month + 1, 0));
  if (lastDay(year).getTime() < start) year += 1;
  return lastDay(year).toISOString().slice(0, 10);
}

const text = (t, marks) => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const para = (...content) => ({ type: 'paragraph', content });
const strong = [{ type: 'strong' }];

const ACTION_LABEL = {
  limit: 'Limit or prohibition',
  notify: 'Notify',
  submit: 'Submit',
  publish: 'Publish on website',
  retain: 'Retain',
  implement: 'Implement',
  monitor: 'Monitor or audit',
  prepare: 'Prepare',
  comply_external: 'Comply with another instrument',
  other: 'Other',
};

// "34(a)" for sub-item a of condition 34, so it never reads like the inserted condition "34A".
export function conditionLabel(item) {
  return `${item.ref}${item.sub ? `(${item.sub})` : ''}`;
}

export function describe(item, approval, conditionText) {
  const rows = [
    ['Action', ACTION_LABEL[item.action] || item.action],
    ['Timing', TIMING_LABEL[item.timing] || item.timing],
    ['Deadline or frequency', item.period || '—'],
    ['Starts when', item.trigger_event || '—'],
    ['Recipient', item.recipient],
    ['Only if something happens', item.conditional === 'yes' ? 'Yes' : 'No'],
  ];
  const content = [
    para(text(`${approval.name}, condition ${conditionLabel(item)}${item.page ? `, page ${item.page}` : ''}`, strong)),
    { type: 'blockquote', content: [para(text(item.quote || '(no quote returned)'))] },
    {
      type: 'table',
      attrs: { isNumberColumnEnabled: false, layout: 'default' },
      content: rows.map(([k, v]) => ({
        type: 'tableRow',
        content: [
          { type: 'tableHeader', content: [para(text(k))] },
          { type: 'tableCell', content: [para(text(String(v)))] },
        ],
      })),
    },
  ];
  if (conditionText) {
    content.push({ type: 'expand', attrs: { title: `Full text of condition ${item.ref}` }, content: [para(text(conditionText.slice(0, 30000)))] });
  }
  const check =
    item.quoteCheck === 'found' && item.quoteCut
      ? 'The app found this quote word for word in the condition text, but it looks cut short: read the full text above.'
      : item.quoteCheck === 'found'
      ? 'The app found this quote word for word in the condition text.'
      : item.quoteCheck === 'notFound'
        ? 'Warning: the app did not find this quote word for word in the condition text. Compare it with the full text above before relying on it.'
        : '';
  if (check) content.push(para(text(check, item.quoteCheck === 'notFound' || item.quoteCut ? strong : undefined)));
  if (item.direction === 'opposite') {
    const said = item.timing === 'after_event' ? 'after' : 'before';
    const other = said === 'before' ? 'after' : 'before';
    content.push(para(text(`Check the deadline: it says "${said}" the event, but the condition text gives this period ${other} it. Correct the timing if needed.`, strong)));
  }
  const changed = changedParts(item);
  if (changed.includes('deadline')) {
    content.push(para(text(`Deadline rule corrected in the review before this work item was created. The Forge LLM had read: ${whenText({ ...item, ...item.edited })}.`, strong)));
  }
  if (changed.includes('action')) {
    content.push(para(text(`Action corrected in the review before this work item was created. The Forge LLM had read: ${item.edited.action}.`, strong)));
  }
  if (changed.includes('recipient')) {
    content.push(para(text(`Recipient corrected in the review before this work item was created. The Forge LLM had read: ${item.edited.recipient}.`, strong)));
  }
  content.push(para(text('Extracted by the Forge LLM from the approval text.', [{ type: 'em' }])));
  return { type: 'doc', version: 1, content };
}

export function issueFields(item, approval, { projectKey, issueTypeId, parentKey, conditionText, today }) {
  const label = conditionLabel(item);
  const summary = `[${approval.ref || approval.name} c.${label}] ${item.summary}`.slice(0, 254);
  const labels = ['obligation', `action-${item.action}`, `timing-${item.timing}`];
  if (item.conditional === 'yes') labels.push('conditional');
  if (item.quoteCheck === 'notFound') labels.push('quote-not-found');
  if (item.quoteCheck === 'found' && item.quoteCut) labels.push('quote-cut');
  if (item.direction === 'opposite') labels.push('check-deadline');
  for (const part of changedParts(item)) labels.push(`${part}-edited`);
  const fields = {
    project: { key: projectKey },
    issuetype: { id: issueTypeId },
    summary,
    description: describe(item, approval, conditionText),
    labels,
  };
  const due = computeDueDate(item, today);
  if (due) fields.duedate = due;
  if (parentKey) fields.parent = { key: parentKey };
  return fields;
}

export function obligationProperty(item, approval) {
  return {
    approval: approval.ref || approval.name,
    approvalName: approval.name,
    region: approval.region || regionOf(approval.name) || null,
    condition: item.ref,
    sub: item.sub,
    action: item.action,
    timing: item.timing,
    period: item.period,
    trigger: item.trigger_event,
    recipient: item.recipient,
    conditional: item.conditional,
    page: item.page,
    quote: item.quote,
    quoteCheck: item.quoteCheck || null,
  };
}

// Guess the approval reference and name from the first pages.
export function guessApproval(pages, filename = '') {
  const head = pages.slice(0, 3).join('\n');
  const ref = head.match(/EPBC\s*(?:ref(?:erence)?\.?|No\.?|number)?\s*:?\s*(\d{4}\s*\/\s*\d{3,5})/i);
  const all = head.split('\n').map((l) => l.trim()).filter(Boolean);
  // The title is above the conditions: never take the name from the text of a condition.
  const first = all.findIndex((l) => /^1[.)]\s+[A-Z]/.test(l) || /^1\.1\.1\s/.test(l));
  const lines = first > 0 ? all.slice(0, first) : all;
  const epr = head.match(/\bEPR\s*\/\s*([A-Z]{2}\s?\d{4}\s?[A-Z]{2})\b/);
  // UK Environment Agency permits: operator then facility right after the Regulations line.
  const regs = lines.findIndex((l) => /Environmental Permitting .*Regulations \d{4}/i.test(l));
  const ukName = !ref && epr && regs >= 0 && lines[regs + 2] ? `${lines[regs + 2]}, ${lines[regs + 1]}` : null;
  // SEPA permits (Scotland): "Permit number: PPC/A/5001793", the site name on the line after "Site location:".
  const ppc = head.match(/\bPPC\s*\/\s*([AB])\s*\/\s*(\d{5,8})\b/);
  const site = all.findIndex((l) => /^Site location:?$/i.test(l));
  const sepaName = !ref && !epr && ppc && site >= 0 && all[site + 1] ? all[site + 1] : null;
  const nameLine = ukName || sepaName || lines.find((l) => /project|mine|extension/i.test(l) && l.length < 140 && !/^(proposed action|action)$/i.test(l));
  const refText = ref ? `EPBC ${ref[1].replace(/\s+/g, '')}` : epr ? `EPR/${epr[1].replace(/\s+/g, '')}` : ppc ? `PPC/${ppc[1]}/${ppc[2]}` : '';
  const fromFile = String(filename).replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim();
  const name = (nameLine || refText || fromFile || 'Approval').replace(/\(EPBC ref[^)]*\)/i, '').trim();
  return { ref: refText, name: refText && !name.includes(refText) ? `${name} (${refText})` : name, region: regionOf(pages.join('\n')) };
}
