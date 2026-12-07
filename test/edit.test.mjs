// Deadline rules corrected in the review table before the work items are created.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanEdit, editRecord, mergeEdit, originalOf, withEdits } from '../src/lib/edit.js';
import { issueFields, obligationProperty } from '../src/lib/register.js';

// Tarrawonga condition 36, as one run of the model read it ("5 years before the date of approval").
const TEXT = 'If, at any time after 5 years from the date of this approval, the person taking the action has not substantially commenced the action, then the person taking the action must not substantially commence the action without the written agreement of the Minister.';
const MODEL = { key: '36||limit|1', ref: '36', sub: '', action: 'limit', timing: 'before_event', period: '5 years', trigger_event: 'date of approval', direction: 'opposite', summary: 'Do not substantially commence the action after 5 years without the written agreement of the Minister.', quote: 'must not substantially commence the action without the written agreement of the Minister', recipient: 'minister', conditional: 'yes' };

test('a correction replaces the reading, keeps the model one, and re-checks the direction', () => {
  const record = editRecord(MODEL, { timing: 'after_event', period: '5 years', trigger_event: 'date of approval' }, TEXT);
  assert.equal(record.direction, 'ok');
  const item = mergeEdit(MODEL, record);
  assert.equal(item.timing, 'after_event');
  assert.equal(item.direction, 'ok');
  assert.deepEqual(item.edited, { timing: 'before_event', period: '5 years', trigger_event: 'date of approval', direction: 'opposite' });
  assert.deepEqual(originalOf(item), MODEL);
});

test('putting back what the model read removes the correction', () => {
  const edited = mergeEdit(MODEL, editRecord(MODEL, { timing: 'after_event', period: '5 years', trigger_event: 'date of approval' }, TEXT));
  assert.equal(editRecord(originalOf(edited), { timing: 'before_event', period: ' 5 years ', trigger_event: 'date of approval' }, TEXT), null);
});

test('only known timings are accepted, and text is trimmed to the register limits', () => {
  assert.throws(() => cleanEdit({ timing: 'sometimes' }), /unknown timing/);
  const e = cleanEdit({ timing: 'periodic', period: `  ${'x'.repeat(80)} `, trigger_event: 'y'.repeat(300) });
  assert.equal(e.period.length, 60);
  assert.equal(e.trigger_event.length, 200);
});

test('stored corrections are applied by key, other items are untouched', () => {
  const other = { ...MODEL, key: '37||retain|1', ref: '37' };
  const out = withEdits([MODEL, other], { '36||limit|1': { timing: 'after_event', period: '5 years', trigger_event: 'date of approval', direction: 'ok' } });
  assert.equal(out[0].timing, 'after_event');
  assert.equal(out[1], other);
  assert.deepEqual(withEdits([MODEL], null), [MODEL]);
});

test('the work item says what was corrected, and the property holds the corrected rule', () => {
  const item = mergeEdit(MODEL, editRecord(MODEL, { timing: 'after_event', period: '5 years', trigger_event: 'date of approval' }, TEXT));
  const fields = issueFields(item, { ref: 'EPBC 2011/5923', name: 'Tarrawonga' }, { projectKey: 'TST', issueTypeId: '1', conditionText: TEXT, today: new Date('2026-12-07') });
  assert.ok(fields.labels.includes('deadline-edited'));
  assert.ok(!fields.labels.includes('check-deadline'));
  const text = JSON.stringify(fields.description);
  assert.match(text, /corrected in the review/);
  assert.match(text, /5 years before date of approval/);
  assert.equal(obligationProperty(item, { ref: 'EPBC 2011/5923', name: 'Tarrawonga' }).timing, 'after_event');
});
