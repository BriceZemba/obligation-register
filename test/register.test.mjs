// Due dates set when the work items are created.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDueDate, guessApproval } from '../src/lib/register.js';

const today = new Date('2026-12-06T00:00:00Z');
const due = (period) => computeDueDate({ period }, today);

test('a one-off date keeps its exact day, even in the past', () => {
  assert.equal(due('by 30 June 2021'), '2021-06-30');
  assert.equal(due('June 30, 2021'), '2021-06-30');
});

test('a fixed day each year gives the next occurrence', () => {
  assert.equal(due('by 30 August each year'), '2027-08-30');
  assert.equal(due('31st of March'), '2027-03-31');
  assert.equal(due('December 20'), '2026-12-20');
});

test('end of a month gives its last day', () => {
  assert.equal(due('by the end of March'), '2027-03-31');
  assert.equal(due('end of February'), '2027-02-28');
});

test('29 February moves to the next leap year; impossible dates give nothing', () => {
  assert.equal(due('29 February'), '2028-02-29');
  assert.equal(due('31 June'), null);
});

test('event-driven periods get no date until the event happens', () => {
  assert.equal(due('within 5 business days'), null);
  assert.equal(due(''), null);
});

test('approval reference and name are read from the first page', () => {
  const pages = ['Approval\nNarrabri Underground Mine Stage 3 Extension Project (EPBC 2019/8427)\nConditions\n1. The approval holder must...', ''];
  const a = guessApproval(pages, 'file.pdf');
  assert.equal(a.ref, 'EPBC 2019/8427');
  assert.match(a.name, /^Narrabri Underground Mine Stage 3 Extension Project/);
});

test('SEPA permit: reference PPC/A/... and the site name, region Scotland', () => {
  const pages = ['Permit No: PPC/A/5001793\nNotice: Grant of Permit\nThis permit has been granted by the Scottish Environment Protection Agency (SEPA).\nPermit number: PPC/A/5001793\nSite location:\nCrofthead CO2 Recovery & Dry Ice Production Facility\nCrofthead Farm\n1.1.1 The permitted installation is described below.'];
  const a = guessApproval(pages, 'permit.pdf');
  assert.equal(a.ref, 'PPC/A/5001793');
  assert.equal(a.name, 'Crofthead CO2 Recovery & Dry Ice Production Facility (PPC/A/5001793)');
  assert.equal(a.region, 'GB-SCT');
});
