// Corrections a person makes in the review table, before the work items are created: the deadline
// rule, the action and the recipient. The model's reading is kept beside the correction, so the
// work item can say what was changed.
// Pure functions, shared by the resolver, the review table and the tests.
import { timingCheck } from './timing.js';
import { ACTION_LABEL, RECIPIENT_LABEL } from './vocab.js';

export const TIMING_LABEL = {
  ongoing: 'Ongoing (at all times)',
  before_commencement: 'Before commencement',
  after_event: 'Within a period after an event',
  before_event: 'A period before an event',
  periodic: 'Periodic',
  on_request: 'On request',
};

export const TIMING_CHOICES = Object.entries(TIMING_LABEL).map(([value, label]) => ({ value, label }));

const DEADLINE = ['timing', 'period', 'trigger_event'];
const FIELDS = [...DEADLINE, 'action', 'recipient'];

// What a person typed, kept to the values the register accepts. Action and recipient are optional:
// a correction saved before they could be edited has only the deadline.
export function cleanEdit(e) {
  const timing = String(e?.timing || '');
  if (!TIMING_LABEL[timing]) throw new Error(`unknown timing "${timing}"`);
  const out = {
    timing,
    period: String(e?.period || '').trim().slice(0, 60),
    trigger_event: String(e?.trigger_event || '').trim().slice(0, 200),
  };
  if (e?.action !== undefined) {
    if (!ACTION_LABEL[e.action]) throw new Error(`unknown action "${e.action}"`);
    out.action = e.action;
  }
  if (e?.recipient !== undefined) {
    if (!RECIPIENT_LABEL[e.recipient]) throw new Error(`unknown recipient "${e.recipient}"`);
    out.recipient = e.recipient;
  }
  return out;
}

// The model's own reading of an item, whether or not it was edited since.
export function originalOf(item) {
  if (!item.edited) return item;
  const { edited, ...rest } = item;
  return { ...rest, ...edited };
}

const same = (a, b, f) => String(a[f] || '') === String(b[f] || '');

// The stored correction for an item, or null when the person put back what the model read.
export function editRecord(original, fields, conditionText) {
  const next = { ...original, ...cleanEdit(fields) };
  if (FIELDS.every((f) => same(next, original, f))) return null;
  return {
    timing: next.timing,
    period: next.period,
    trigger_event: next.trigger_event,
    direction: timingCheck(next, conditionText),
    action: next.action,
    recipient: next.recipient,
  };
}

// The item as the review table and the register see it, with the model's reading kept in `edited`.
export function mergeEdit(item, record) {
  if (!record) return item;
  const original = originalOf(item);
  return {
    ...original,
    timing: record.timing,
    period: record.period,
    trigger_event: record.trigger_event,
    direction: record.direction,
    action: record.action ?? original.action,
    recipient: record.recipient ?? original.recipient,
    edited: {
      timing: original.timing,
      period: original.period,
      trigger_event: original.trigger_event,
      direction: original.direction,
      action: original.action,
      recipient: original.recipient,
    },
  };
}

// Which parts of an item a person changed: 'deadline', 'action', 'recipient'.
export function changedParts(item) {
  if (!item.edited) return [];
  const was = { ...item, ...item.edited };
  const parts = [];
  if (!DEADLINE.every((f) => same(item, was, f))) parts.push('deadline');
  if (!same(item, was, 'action')) parts.push('action');
  if (!same(item, was, 'recipient')) parts.push('recipient');
  return parts;
}

export function withEdits(items, edits) {
  if (!edits) return items;
  return items.map((i) => (edits[i.key] ? mergeEdit(i, edits[i.key]) : i));
}
