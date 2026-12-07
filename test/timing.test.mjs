// Direction check: "before" or "after" the event, compared with the condition text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timingCheck } from '../src/lib/timing.js';

test('"after 5 years from the date of this approval" read as "before" is flagged (Tarrawonga condition 36)', () => {
  const text = 'If, at any time after 5 years from the date of this approval, the person taking the action has not substantially commenced the action, then the person taking the action must not substantially commence the action without the written agreement of the Minister.';
  assert.equal(timingCheck({ timing: 'before_event', period: '5 years' }, text), 'opposite');
});

test('"within 5 years from the date of this approval" read as "before" is flagged (Narrabri condition 32)', () => {
  const text = 'If the commencement of the Action does not occur within 5 years from the date of this approval, then the approval holder must not commence the Action without the prior written agreement of the Minister.';
  assert.equal(timingCheck({ timing: 'before_event', period: '5 years' }, text), 'opposite');
  assert.equal(timingCheck({ timing: 'after_event', period: '5 years' }, text), 'ok');
});

test('correct directions pass', () => {
  assert.equal(timingCheck({ timing: 'after_event', period: '5 business days' }, 'must notify the Department within 5 business days of becoming aware.'), 'ok');
  assert.equal(timingCheck({ timing: 'before_event', period: '60 business days' }, 'must apply at least 60 business days before the expiry date of this approval.'), 'ok');
  assert.equal(timingCheck({ timing: 'after_event', period: 'five (5) business days' }, 'within five (5) business days after approval of the plan'), 'ok');
});

test('no clear mention, or no length of time: no verdict', () => {
  assert.equal(timingCheck({ timing: 'before_event', period: '5 years' }, 'must be done in good time.'), 'unknown');
  assert.equal(timingCheck({ timing: 'after_event', period: 'same time' }, 'at the same time as publication'), 'unknown');
  assert.equal(timingCheck({ timing: 'periodic', period: '3 months' }, 'within 3 months of every anniversary'), 'unknown');
});

test('no length of time: the words around the event decide (Tarrawonga condition 36, second run)', () => {
  const text = 'If, at any time after 5 years from the date of this approval, the person taking the action has not substantially commenced the action, then the person taking the action must not substantially commence the action without the written agreement of the Minister.';
  assert.equal(timingCheck({ timing: 'before_event', period: '', trigger_event: 'date of approval' }, text), 'opposite');
  assert.equal(timingCheck({ timing: 'after_event', period: '', trigger_event: 'date of approval' }, text), 'ok');
});

test('no length of time, correct direction or event not named: no false alert', () => {
  const text = 'Prior to the commencement of the action, the approval holder must submit the plan for approval.';
  assert.equal(timingCheck({ timing: 'before_event', period: '', trigger_event: 'commencement of the action' }, text), 'ok');
  assert.equal(timingCheck({ timing: 'after_event', period: '', trigger_event: "Minister's direction" }, text), 'unknown');
});

test('no length of time: "from" or "the following" as a place is not a time (Tarrawonga condition 11)', () => {
  const text = 'If the person taking the action proposes to undertake any action within areas secured under condition 6, then approval to undertake that action must be obtained in writing from the Minister. If the Minister agrees to the action within the offset areas, the area identified for the action must be excised from the offset area and alternative offsets secured by the person taking the action.';
  assert.equal(timingCheck({ timing: 'before_event', period: '', trigger_event: 'proposed action within secured offset areas' }, text), 'unknown');
  assert.equal(timingCheck({ timing: 'before_event', period: '', trigger_event: 'offset areas secured' }, 'The plan must list the following offset areas secured under condition 6.'), 'unknown');
});

test('before commencement is checked like before an event (Tarrawonga condition 36, third run)', () => {
  const text = 'If, at any time after 5 years from the date of this approval, the person taking the action has not substantially commenced the action, then the person taking the action must not substantially commence the action without the written agreement of the Minister.';
  assert.equal(timingCheck({ timing: 'before_commencement', period: '', trigger_event: 'date of approval' }, text), 'opposite');
  const plan = 'Prior to the commencement of construction, the approval holder must submit the plan for approval.';
  assert.equal(timingCheck({ timing: 'before_commencement', period: '', trigger_event: '' }, plan), 'ok');
  assert.equal(timingCheck({ timing: 'before_commencement', period: '', trigger_event: 'commencement of construction' }, plan), 'ok');
  assert.equal(timingCheck({ timing: 'before_commencement', period: '', trigger_event: '' }, 'The plan must be submitted for approval.'), 'unknown');
});
