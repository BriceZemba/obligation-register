// Deadline rules corrected by a person in the review table, before the work items are created.
// The model's reading is kept beside the correction, so the work item can say what was changed.
// Pure functions, shared by the resolver, the review table and the tests.
import { timingCheck } from './timing.js';

export const TIMING_LABEL = {
  ongoing: 'Ongoing (at all times)',
  before_commencement: 'Before commencement',
  after_event: 'Within a period after an event',
  before_event: 'A period before an event',
  periodic: 'Periodic',
  on_request: 'On request',
};

export const TIMING_CHOICES = Object.entries(TIMING_LABEL).map(([value, label]) => ({ value, label }));

const FIELDS = ['timing', 'period', 'trigger_event'];

// What a person typed, kept to the values the register accepts.
export function cleanEdit(e) {
  const timing = String(e?.timing || '');
  if (!TIMING_LABEL[timing]) throw new Error(`unknown timing "${timing}"`);
  return {
    timing,
    period: String(e?.period || '').trim().slice(0, 60),
    trigger_event: String(e?.trigger_event || '').trim().slice(0, 200),
  };
}

// The model's own reading of an item, whether or not it was edited since.
export function originalOf(item) {
  if (!item.edited) return item;
  const { edited, ...rest } = item;
  return { ...rest, ...edited };
}

// The stored correction for an item, or null when the person put back what the model read.
export function editRecord(original, fields, conditionText) {
  const next = { ...original, ...cleanEdit(fields) };
  if (FIELDS.every((f) => String(next[f] || '') === String(original[f] || ''))) return null;
  return { timing: next.timing, period: next.period, trigger_event: next.trigger_event, direction: timingCheck(next, conditionText) };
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
    edited: { timing: original.timing, period: original.period, trigger_event: original.trigger_event, direction: original.direction },
  };
}

export function withEdits(items, edits) {
  if (!edits) return items;
  return items.map((i) => (edits[i.key] ? mergeEdit(i, edits[i.key]) : i));
}
