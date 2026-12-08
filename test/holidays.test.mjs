// Public holidays used by business-day deadlines, against published calendars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { holidays, isBusinessDay, regionOf } from '../src/lib/holidays.js';

const has = (year, region, date) => holidays(year, region).has(date);

test('NSW 2025: Easter, King\'s Birthday, Labour Day', () => {
  for (const d of ['2025-01-01', '2025-01-27', '2025-04-18', '2025-04-21', '2025-04-25', '2025-06-09', '2025-10-06', '2025-12-25', '2025-12-26']) {
    assert.ok(has(2025, 'AU-NSW', d), d);
  }
});

test('Anzac Day on a Saturday: ACT adds the Monday; NSW does from 2026 only', () => {
  assert.ok(has(2026, 'AU-ACT', '2026-04-27'));
  assert.ok(has(2026, 'AU-NSW', '2026-04-27'));
  assert.ok(has(2020, 'AU-ACT', '2020-04-27'));
  assert.ok(!has(2020, 'AU-NSW', '2020-04-27'));
});

test('all eight states and territories: 2026 equals the Fair Work Ombudsman list', () => {
  const file = JSON.parse(readFileSync(new URL('../evidence/data/fairwork-2026-public-holidays.json', import.meta.url), 'utf8'));
  for (const region of ['AU-ACT', 'AU-NSW', 'AU-NT', 'AU-QLD', 'AU-SA', 'AU-TAS', 'AU-VIC', 'AU-WA']) {
    assert.deepEqual([...holidays(2026, region)].sort(), [...file[region]].sort(), region);
  }
});

test('part-day and area-only holidays do not stop a business day', () => {
  assert.equal(isBusinessDay(new Date('2026-12-24T00:00:00Z'), 'AU-QLD'), true); // Christmas Eve from 6 pm
  assert.equal(isBusinessDay(new Date('2026-08-12T00:00:00Z'), 'AU-QLD'), true); // Royal Queensland Show, Brisbane only
  assert.equal(isBusinessDay(new Date('2026-02-09T00:00:00Z'), 'AU-TAS'), true); // Royal Hobart Regatta, some areas
});

test('Scotland, Northern Ireland, Ireland, New Zealand; "none" means weekends only', () => {
  assert.ok(has(2026, 'GB-SCT', '2026-11-30')); // St Andrew's Day
  assert.ok(has(2026, 'GB-SCT', '2026-01-02'));
  assert.ok(has(2026, 'GB-NIR', '2026-03-17'));
  assert.ok(has(2026, 'IE', '2026-02-02')); // St Brigid's Day
  assert.ok(has(2026, 'NZ', '2026-02-06')); // Waitangi Day
  assert.equal(holidays(2026, 'none').size, 0);
  assert.equal(isBusinessDay(new Date('2026-12-25T00:00:00Z'), 'none'), true);
});

test('ACT only: Canberra Day and Reconciliation Day', () => {
  assert.ok(has(2025, 'AU-ACT', '2025-03-10'));
  assert.ok(has(2025, 'AU-ACT', '2025-06-02'));
  assert.ok(!has(2025, 'AU-NSW', '2025-03-10'));
});

// Christmas or Boxing Day on a weekend stays in the app's list next to its substitute Monday;
// a weekend is never a business day, so only weekdays are compared.
test('England and Wales: weekday bank holidays equal the GOV.UK file, 2018 to 2027', () => {
  const file = JSON.parse(readFileSync(new URL('../evidence/data/govuk-bank-holidays.json', import.meta.url), 'utf8'));
  const official = file['england-and-wales'].events.map((e) => e.date).filter((d) => d >= '2018' && d < '2028');
  const years = [...new Set(official.map((d) => Number(d.slice(0, 4))))];
  const weekday = (d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
  const ours = years.flatMap((y) => [...holidays(y, 'UK')]).filter(weekday).sort();
  assert.deepEqual(ours, [...official].filter(weekday).sort());
});

test('weekends are never business days; ordinary weekdays are', () => {
  assert.equal(isBusinessDay(new Date('2025-06-07T00:00:00Z'), 'AU'), false);
  assert.equal(isBusinessDay(new Date('2025-06-10T00:00:00Z'), 'AU-NSW'), true);
  assert.equal(isBusinessDay(new Date('2025-06-09T00:00:00Z'), 'AU-NSW'), false);
});

test('region is guessed from the approval text', () => {
  assert.equal(regionOf('Narrabri Underground Mine, New South Wales (EPBC 2019/8427)'), 'AU-NSW');
  assert.equal(regionOf('Canberra, Australian Capital Territory'), 'AU-ACT');
  assert.equal(regionOf('ENVIRONMENT PROTECTION AND BIODIVERSITY CONSERVATION ACT 1999, EPBC'), 'AU');
  assert.equal(regionOf('Permit number EPR/AB1234CD'), 'UK');
  assert.equal(regionOf('Gladstone, Queensland (EPBC 2021/8875)'), 'AU-QLD');
  assert.equal(regionOf('near Kalgoorlie, Western Australia'), 'AU-WA');
  assert.equal(regionOf('Permit PPC/A/1234567, Scottish Environment Protection Agency'), 'GB-SCT');
  assert.equal(regionOf('no clue here'), null);
});
