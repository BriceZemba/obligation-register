// Condition labels: a sub-item reads "34(a)", never like the inserted condition "34A".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conditionLabel } from '../src/lib/register.js';

test('sub-items are shown in brackets, inserted conditions keep their capital letter', () => {
  assert.equal(conditionLabel({ ref: '34', sub: 'a' }), '34(a)');
  assert.equal(conditionLabel({ ref: '34A', sub: '' }), '34A');
  assert.equal(conditionLabel({ ref: '34B', sub: 'b' }), '34B(b)');
  assert.equal(conditionLabel({ ref: '19', sub: '' }), '19');
});
