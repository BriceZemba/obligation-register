// Quote check: the clause the model quotes must be in the condition text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalise, checkQuote, quoteLooksCut } from '../src/lib/quote.js';

const condition = 'The approval holder must notify the Department in writing within 5 business days of becoming aware of any incident.';

test('exact quote is found', () => {
  assert.equal(checkQuote('must notify the Department in writing', condition), 'found');
});

test('typography differences are ignored: curly quotes, dashes, case, spacing', () => {
  assert.equal(normalise('“Approval”  holder – NOTIFY'), '"approval" holder - notify');
  assert.equal(checkQuote('MUST  notify   the department', condition), 'found');
});

test('a word broken across lines with a hyphen is joined', () => {
  assert.equal(checkQuote('becoming aware', 'within 5 days of becom-\ning aware of it'), 'found');
});

test('parts separated by an ellipsis must appear in order', () => {
  assert.equal(checkQuote('must notify ... within 5 business days', condition), 'found');
  assert.equal(checkQuote('within 5 business days … must notify', condition), 'notFound');
});

test('a reworded quote is flagged', () => {
  assert.equal(checkQuote('must tell the Department within a week', condition), 'notFound');
});

test('a final full stop added by the model is tolerated', () => {
  assert.equal(checkQuote('becoming aware of any incident.', 'of becoming aware of any incident within'), 'found');
});

test('no quote returns none', () => {
  assert.equal(checkQuote('', condition), 'none');
  assert.equal(checkQuote(undefined, condition), 'none');
});

test('a quote found word for word but cut short is flagged (Tarrawonga condition 32)', () => {
  assert.equal(quoteLooksCut('must publish a report on their'), true);
  assert.equal(quoteLooksCut('within 14 days'), true);
  assert.equal(quoteLooksCut('must publish a report on their website addressing compliance'), false);
  assert.equal(quoteLooksCut('must notify the Department in writing within 5 business days of becoming aware of any incident.'), false);
});
