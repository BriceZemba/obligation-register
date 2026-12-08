// Condition reader: numbered conditions found by rules, no AI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segmentReport, pagesWithoutText, pageList, isGarbled } from '../src/lib/segment.js';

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

// Tarrawonga EPBC 2011/5923 (variation of 2019): a two-column variation table whose left column
// ("Original" / "Variation", "dated", date) is mixed into the condition lines by PDF extraction.
// Lines below are copied from the extracted text of that PDF.
const TARRAWONGA = [
  [
    'Date of Conditions attached to approval',
    'decision',
    'Original Disturbance areas',
    'dated',
    '11/3/2013 1. The person taking the action must not clear more than 13 hectares (ha) of',
    'the EPBC listed ecological community.',
    'Variation 3. The person taking the action must submit to the Minister for approval, by 30',
    'dated June 2016, an approach that:',
    '20/4/2016',
    'a. limits the maximum disturbance;',
    'c . nAmnnc:.tr:::ttpc:. f\'nll:::thnr:::ttinn with thp nprc:.nn t:::tkinn thp :::tf\'tinn tn np\lplnn..... _ ......................',
    'and operate the Boggabri Coal Project.',
    'Variation 5. The person taking the action must publish on their website both the',
    'dated approved approach and the analysis undertaken by independent ecological15/10/2015 experts under condition 3.',
    'Original Direct Offsets',
    'dated',
    '11/3/2013 6. The person taking the action must register a covenant.',
  ].join('\n'),
  [
    'Date of',
    'decision Conditions attached to approval',
    'Original 7. The person taking the action must verify the offset areas.',
    'dated',
    '11/3/2013',
    'Original 8.',
    'dated',
    '11/3/2013',
    'Original 9.',
    'dated',
    '11/3/2013',
    'If the independent review finds that the offset areas do not meet the',
    'requirements of conditions 6, 7 and 9 then additional areas must be included.',
    'The offset areas must be of an overall equivalent or better quality than the',
    'areas being cleared. This means:',
    'a. for the ecological community, offset areas must meet the definition;',
    'Variation 10. The person taking the action may choose to revise a management plan.',
    'Variation 10A. The person taking the action may revoke their choice under condition 10 at',
    'any time by notice to the Department.',
    'Variation 10B. If the Minister gives a notice to the person taking the action that the',
    'Minister is satisfied, conditions 10 and 10A no longer apply.',
    'Variation 10C. Conditions 10, 10A, and 10B are not intended to limit section 143A.',
    'Original 11. If the Minister believes that it is necessary, the person must revise the plan.',
    'Page 10 of 13',
    'Date of Definitions attached to approval',
    'decision',
    'Original Commencement of construction - the commencement of any activities.',
  ].join('\n'),
];

test('variation table: the left column does not end up in the conditions', () => {
  const r = segmentReport(TARRAWONGA);
  const text = r.conditions.map((c) => c.text).join(' ');
  assert.doesNotMatch(text, /\bdated\b|\bOriginal\b|\bVariation\b|\d+\/\d+\/\d{4}|Date of|decision/);
  const byRef = Object.fromEntries(r.conditions.map((c) => [c.ref, c]));
  assert.match(byRef['3'].text, /by 30 June 2016, an approach that/);
  assert.match(byRef['5'].text, /independent ecological experts under condition 3\.$/);
  assert.equal(byRef['6'].heading, 'Direct offsets');
});

test('two numbers printed before their texts: the first paragraph goes to the first number', () => {
  const r = segmentReport(TARRAWONGA);
  const byRef = Object.fromEntries(r.conditions.map((c) => [c.ref, c]));
  assert.match(byRef['8'].text, /^If the independent review finds .* must be included\.$/);
  assert.match(byRef['9'].text, /^The offset areas must be of an overall equivalent/);
  assert.ok(r.notes.some((n) => /Conditions 8 and 9 are printed with both numbers/.test(n)));
});

test('inserted conditions 10A, 10B, 10C (34A to 34C in Tarrawonga) are read as their own conditions', () => {
  const refs = segmentReport(TARRAWONGA).conditions.map((c) => c.ref);
  assert.deepEqual(refs.slice(-5), ['10', '10A', '10B', '10C', '11']);
});

test('reading stops at the definitions table', () => {
  const last = segmentReport(TARRAWONGA).conditions.at(-1);
  assert.doesNotMatch(last.text, /Commencement of construction/);
});

test('damaged characters are marked unreadable and reported', () => {
  const r = segmentReport(TARRAWONGA);
  const c3 = r.conditions.find((c) => c.ref === '3');
  assert.match(c3.text, /\[unreadable text in the PDF\] and operate the Boggabri/);
  assert.doesNotMatch(c3.text, /:::/);
  assert.ok(r.notes.some((n) => /Condition 3 contains unreadable characters on page 1/.test(n)));
});

test('rules and contents dot leaders are not taken for damaged text', () => {
  assert.equal(isGarbled('_______________________________________________________'), false);
  assert.equal(isGarbled('1.2 Scope and Purpose ............................................... 3'), false);
  assert.equal(isGarbled("c . nAmnnc:.tr:::ttpc:. f'nll:::thnr:::ttinn with thp nprc:.nn t:::tkinn"), true);
});

test('without a variation table, words like "dated" stay in the text', () => {
  const pages = ['1. The holder must comply with the approval dated 22 January 2013.\n2. The holder must report.\n3. The holder must publish.'];
  assert.match(segmentReport(pages).conditions[0].text, /approval dated 22 January 2013/);
});

test('SEPA permits: page headers, tables and explanatory notes stay out of the conditions', () => {
  const pages = [
    [
      '2.1 Waste Handling and Storage',
      '2.1.1 The operator shall keep a record of the wastes stored. The said record shall be',
      'Permit Number: PPC/A/5005379',
      'Page 11 of 18',
      'PPC_A_5001793_Permit_schedule',
      'updated weekly.',
      '2.1.2 The operator shall report the record to SEPA each year.',
      'Table 2.1 – Reporting and Notification Requirements',
      'Waste record',
      '2.1.1 At least every',
      '4 years',
      '3 EMISSIONS TO AIR',
      '3.1 Point Source Emissions',
      '3.1.1 Emissions shall not exceed the limits in Table 3.1.',
      'EXPLANATORY NOTES (These Explanatory Notes do not form part of the Permit)',
      '1. BAT It should be noted that every permit has a BAT condition.',
    ].join('\n'),
  ];
  const r = segmentReport(pages);
  assert.equal(r.scheme, 'tiered');
  assert.deepEqual(r.conditions.map((c) => c.ref), ['2.1.1', '2.1.2', '3.1.1']);
  assert.equal(r.conditions[0].text, 'The operator shall keep a record of the wastes stored. The said record shall be updated weekly.');
  assert.equal(r.conditions[1].text, 'The operator shall report the record to SEPA each year.');
  assert.equal(r.conditions[2].text, 'Emissions shall not exceed the limits in Table 3.1.');
});
