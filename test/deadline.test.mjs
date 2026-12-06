// Deadline arithmetic for event-driven obligations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePeriod, shiftDate } from '../src/lib/deadline.js';

test('periods are parsed into days, business days or months', () => {
  assert.deepEqual(parsePeriod('5 business days'), { n: 5, unit: 'business' });
  assert.deepEqual(parsePeriod('10 working days'), { n: 10, unit: 'business' });
  assert.deepEqual(parsePeriod('2 weeks'), { n: 14, unit: 'day' });
  assert.deepEqual(parsePeriod('3 months'), { n: 3, unit: 'month' });
  assert.deepEqual(parsePeriod('1 year'), { n: 12, unit: 'month' });
});

test('a period without a number of days gives no date', () => {
  assert.equal(parsePeriod('as soon as practicable'), null);
  assert.equal(shiftDate('2025-01-10', 'as soon as practicable'), null);
  assert.equal(shiftDate('not a date', '5 days'), null);
});

test('business days skip weekends and NSW public holidays (Easter and Anzac Day 2025)', () => {
  // Thu 17 Apr 2025; Good Friday 18, Easter Monday 21, Anzac Day Fri 25 are holidays.
  assert.equal(shiftDate('2025-04-17', '5 business days', 1, 'AU-NSW'), '2025-04-29');
});

test('calendar days and weeks', () => {
  assert.equal(shiftDate('2025-12-20', '14 days'), '2026-01-03');
  assert.equal(shiftDate('2025-12-20', '2 weeks'), '2026-01-03');
});

test('a period before the event counts backwards', () => {
  assert.equal(shiftDate('2026-03-31', '20 business days', -1, 'AU'), '2026-03-03');
});

test('months end on the last day when the month is shorter', () => {
  assert.equal(shiftDate('2025-03-15', '3 months'), '2025-06-15');
  assert.equal(shiftDate('2025-01-31', '1 month'), '2025-02-28');
  assert.equal(shiftDate('2024-01-31', '1 month'), '2024-02-29');
  assert.equal(shiftDate('2025-01-31', '3 months'), '2025-04-30');
});
