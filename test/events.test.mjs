// Signs of events: search terms built from the trigger of an obligation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventTerms, matches, jqlFor, cqlFor, isOwnDraft } from '../src/lib/events.js';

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
  assert.match(jql, /created < "2026-01-01" AND updated >= "2025-01-01"/);
  assert.match(jql, /AND obligationKind IS EMPTY/); // the register's own work items quote the event
  const cql = cqlFor(t, '2025-01-01', '2025-12-31');
  assert.match(cql, /^type = page AND /);
  assert.match(cql, /title !~ "Compliance table draft"/);
});

test("the app's own Confluence drafts are never a sign, even when search ignores the title filter", () => {
  assert.equal(isOwnDraft('Compliance table draft: EPBC 2019/8427, 2026-01-01 to 2026-12-31 (2026-12-05 19:48 UTC)'), true);
  assert.equal(isOwnDraft('compliance table draft: Vickery'), true);
  assert.equal(isOwnDraft('Impact Response Plan approved by the Minister'), false);
  assert.equal(isOwnDraft(undefined), false);
});
