// One short phrase for the "When" column of the review table, from the fields the model returned.
// Pure function, shared by the review table and its tests.

// "5 business days", "three months", "a year": a length of time, not a moment.
const DURATION = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|thirty|sixty|ninety|a|an)\s+(business\s+|calendar\s+|working\s+)?(day|week|month|year)s?\b/i;
// "same time", "concurrently": no delay, the obligation goes with the event.
const SAME_TIME = /same time|concurrent|simultaneous|at the time/i;

export function whenText(i) {
  const p = String(i.period || '').trim();
  const t = String(i.trigger_event || '').trim();
  const duration = DURATION.test(p);
  switch (i.timing) {
    case 'after_event':
      if (p && SAME_TIME.test(p)) return t ? `at the same time as ${t}` : 'at the same time as the event';
      if (duration) return t ? `within ${p} after ${t}` : `within ${p} after the event`;
      if (p) return t ? `${p}, after ${t}` : p;
      return t ? `after ${t}` : 'after an event';
    case 'before_event':
      if (duration) return t ? `${p} before ${t}` : `${p} before the event`;
      if (p) return t ? `${p}, before ${t}` : p;
      return t ? `before ${t}` : 'before an event';
    case 'before_commencement':
      return `before ${t || 'commencement'}`;
    case 'periodic':
      // "3 months" + "every 12 month anniversary of commencement": within 3 months of each anniversary.
      if (duration && t) return `within ${p} of ${t}`;
      if (p && t) return `${p}, from ${t}`;
      return p || (t ? `periodic, from ${t}` : 'periodic');
    case 'on_request':
      return duration ? `within ${p} of a request` : p ? `${p}, on request` : 'on request';
    default:
      return t ? `ongoing (${t})` : 'ongoing';
  }
}
