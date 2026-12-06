// Condition reader: numbered conditions found by rules, no AI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segmentReport, pagesWithoutText, pageList } from '../src/lib/segment.js';

test('flat numbering "1." is read in sequence, across pages', () => {
  const pages = [
    'CONDITIONS\n1. The approval holder must comply with the plan.\n2. The approval holder must notify the Department\nwithin 5 business days.',
    'Page 2 of 3\n3. The approval holder must publish the report.\n4. The approval holder must retain records.',
  ];
  const r = segmentReport(pages);
  assert.equal(r.scheme, 'flat');
  assert.deepEqual(r.conditions.map((c) => [c.ref, c.page]), [['1', 1], ['2', 1], ['3', 2], ['4', 2]]);
  assert.match(r.conditions[1].text, /notify the Department within 5 business days/);
});

test('numbering that restarts under SCHEDULE headings gets schedule refs', () => {
  const pages = ['SCHEDULE 2\n1. Must do A.\n2. Must do B.\nSCHEDULE 3\n1. Must do C.\n2. Must do D.'];
  const refs = segmentReport(pages).conditions.map((c) => c.ref);
  assert.deepEqual(refs, ['S2-1', 'S2-2', 'S3-1', 'S3-2']);
});

test('no numbered conditions: page blocks, with a warning', () => {
  const r = segmentReport(['This permit has prose only and no numbered conditions at all, just paragraphs of text that go on.']);
  assert.equal(r.scheme, 'blocks');
  assert.equal(r.conditions[0].ref, 'p1.1');
  assert.equal(r.notes.length, 1);
});

test('scanned pages (no text) inside a text PDF are named', () => {
  const text = 'x'.repeat(100);
  assert.deepEqual(pagesWithoutText([text, '', ' ', text, '']), [2, 3, 5]);
  assert.deepEqual(pagesWithoutText(['', '']), []); // fully scanned: handled as "no text" elsewhere
});

test('page lists are short and readable', () => {
  assert.equal(pageList([3]), '3');
  assert.equal(pageList([3, 4]), '3, 4');
  assert.equal(pageList([2, 3, 4, 7, 9, 10]), '2 to 4, 7 and 9, 10');
});
