// "When" column of the review table: one readable phrase from timing, period and trigger.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whenText } from '../src/lib/when.js';

test('periodic with a delay after each anniversary keeps both parts (Tarrawonga condition 32)', () => {
  const i = { timing: 'periodic', period: '3 months', trigger_event: 'every 12 month anniversary of Commencement of construction' };
  assert.equal(whenText(i), 'within 3 months of every 12 month anniversary of Commencement of construction');
});

test('"concurrent" or "same time" is not read as a length of time (Tarrawonga condition 26)', () => {
  assert.equal(whenText({ timing: 'after_event', period: 'concurrent', trigger_event: 'publication of the plan' }), 'at the same time as publication of the plan');
  assert.equal(whenText({ timing: 'after_event', period: 'same time', trigger_event: 'submitting a request' }), 'at the same time as submitting a request');
});

test('a delay after an event', () => {
  assert.equal(whenText({ timing: 'after_event', period: '5 business days', trigger_event: 'approval of the plan' }), 'within 5 business days after approval of the plan');
  assert.equal(whenText({ timing: 'after_event', period: '', trigger_event: 'the direction' }), 'after the direction');
  assert.equal(whenText({ timing: 'after_event', period: '', trigger_event: '' }), 'after an event');
});

test('periodic without a delay', () => {
  assert.equal(whenText({ timing: 'periodic', period: 'annual', trigger_event: '' }), 'annual');
  assert.equal(whenText({ timing: 'periodic', period: 'end of March', trigger_event: 'commencement of the action' }), 'end of March, from commencement of the action');
});

test('before an event, on request, ongoing', () => {
  assert.equal(whenText({ timing: 'before_event', period: '60 business days', trigger_event: 'expiry of the approval' }), '60 business days before expiry of the approval');
  assert.equal(whenText({ timing: 'before_commencement', period: '', trigger_event: '' }), 'before commencement');
  assert.equal(whenText({ timing: 'on_request', period: '30 days', trigger_event: '' }), 'within 30 days of a request');
  assert.equal(whenText({ timing: 'ongoing', period: '', trigger_event: '' }), 'ongoing');
});
