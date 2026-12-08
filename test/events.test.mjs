// Signs of events: search terms built from the trigger of an obligation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventTerms, matches, jqlFor, cqlFor, isOwnDraft, definedTerms, beforePeriod } from '../src/lib/events.js';

test('a named plan is searched with the event word', () => {
  const t = eventTerms('approval of the Water Management Plan by the NSW Planning Secretary');
  assert.equal(t.event[0], 'approval');
  assert.deepEqual(t.about, ['Water Management Plan', 'NSW Planning Secretary']);
  assert.ok(matches(t, 'The revised WMP (Water Management Plan) was approved by DPHI on 21 August 2025.'));
  assert.ok(!matches(t, 'The Water Management Plan was reviewed in March.'));
});

test('without a name, the content words must all appear; codes are ignored', () => {
  const t = eventTerms('application to modify State development consent conditions B39-B54 and B101-B106 is made');
  assert.deepEqual(t.about, ['state', 'development']);
  assert.equal(t.mode, 'all');
  assert.ok(matches(t, 'An application to modify the State development consent was lodged.'));
  assert.ok(!matches(t, 'An application to modify SSD-7480 was lodged.'));
});

test('specific events are searched alone; vague triggers are not searched', () => {
  assert.deepEqual(eventTerms('becoming aware of the incident or non-compliance').about, []);
  assert.equal(eventTerms('date of this approval'), null);
  assert.equal(eventTerms('end of March each year'), null);
  // "Action" is too generic: on the demo site it matched unrelated Confluence pages.
  assert.equal(eventTerms('completion of the Action'), null);
  assert.equal(eventTerms(''), null);
  // Words of time say when, not what: on the demo site "occurring within" matched unrelated pages.
  assert.equal(eventTerms('commencement of the Action not occurring within 5 years of the approval date'), null);
});

test('event words match whole words only', () => {
  const t = eventTerms('retirement of the credits');
  assert.ok(matches(t, 'Credits retired on 26 April; retirement report published.'));
  assert.ok(!matches(t, 'Retirements planned for the credits team'));
});

test('JQL and CQL cover the period and leave out the app drafts', () => {
  const t = eventTerms('approval of the Water Management Plan');
  const jql = jqlFor(t, '2025-01-01', '2025-12-31');
  assert.match(jql, /text ~ "approval" OR text ~ "approved"/);
  assert.match(jql, /text ~ "\\"Water Management Plan\\""/);
  // No lower bound: an event of an earlier year (credits retired in 2024) still started its clock.
  // Three years back, not more: older pages are mostly unrelated.
  assert.match(jql, /created < "2026-01-01" AND updated >= "2022-01-01" AND obligationKind/);
  assert.match(jql, /ORDER BY created DESC$/);
  assert.match(jql, /AND obligationKind IS EMPTY/); // the register's own work items quote the event
  const cql = cqlFor(t, '2025-01-01', '2025-12-31');
  assert.match(cql, /^type = page AND /);
  assert.match(cql, /lastmodified >= "2022-01-01"/);
  assert.match(cql, /title !~ "Compliance table draft"/);
});

test("the app's own Confluence drafts are never a sign, even when search ignores the title filter", () => {
  assert.equal(isOwnDraft('Compliance table draft: EPBC 2019/8427, 2026-01-01 to 2026-12-31 (2026-12-05 19:48 UTC)'), true);
  assert.equal(isOwnDraft('compliance table draft: Vickery'), true);
  assert.equal(isOwnDraft('Impact Response Plan approved by the Minister'), false);
  assert.equal(isOwnDraft(undefined), false);
});

test('a change, a modification, a variation and an amendment are one kind of event', () => {
  const t = eventTerms('formally proposing a change to the State development consent');
  for (const w of ['change', 'modification', 'modify', 'variation', 'amendment', 'proposing']) assert.ok(t.event.includes(w), w);
});

const DEFS = [
  'Part C - Definitions',
  'Action means the Vickery Extension Project, Gunnedah, NSW (EPBC 2016/7649) as described in',
  'the NSW Assessment Report.',
  'Commence the Action or Commencement of the Action means the first instance of any',
  'specified activity.',
  'State development consent means the consent for SSD-7480, as modified from time to time.',
  'Website means a set of related web pages. Department, John Gorton Building, Canberra ACT 2600.',
  'Business day means a day that is not a Saturday, Sunday or public holiday.',
].join(String.fromCharCode(10));

test('terms the approval defines are read with the codes of their definition', () => {
  const d = definedTerms(DEFS);
  const by = Object.fromEntries(d.map((x) => [x.term, x.codes]));
  assert.deepEqual(by['State development consent'], ['SSD-7480']);
  assert.deepEqual(by['Commencement of the Action'], []);
  assert.deepEqual(by['Commence the Action'], []);
  assert.ok('Business day' in by);
  assert.ok(!('Action' in by)); // one word and no code other than the approval's own EPBC number
  assert.ok(!('Website' in by)); // a postcode is not a code
});

test('a defined term is searched as a phrase, with its codes', () => {
  const d = definedTerms(DEFS);
  const t = eventTerms('formally proposing a change to the State development consent', d);
  assert.equal(t.mode, 'any');
  assert.deepEqual(t.about, ['State development consent', 'SSD-7480']);
  assert.ok(matches(t, 'Application to modify SSD-7480 lodged with DPHI in 2024.'));
  const c = eventTerms('completion of the Action', d);
  assert.equal(c, null); // "completion of the Action" is not defined here, and "Action" alone is too common
  const s = eventTerms('date of commencement of the action', d);
  assert.deepEqual(s.about, ['Commencement of the Action']);
  assert.ok(matches(s, 'Commencement of the Action was notified on 27 February 2023.'));
  assert.ok(!matches(s, 'Commencement of the sampling program.'));
});

test('a sign dated before the period is marked so', () => {
  assert.equal(beforePeriod('2024-04-26', '2025-01-01'), true);
  assert.equal(beforePeriod('2025-03-02', '2025-01-01'), false);
  assert.equal(beforePeriod(undefined, '2025-01-01'), false);
});
