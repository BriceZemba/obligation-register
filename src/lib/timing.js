// Check the direction of a deadline against the condition text, without AI.
// The model sometimes reads "after 5 years from the date of this approval" as "5 years before".
// If every place where the condition text gives the item's period says the opposite direction,
// the item is flagged for review. When the item has no length of time, or the text never gives
// it, the words around the event in the text are used instead. Pure function.

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30, sixty: 60, ninety: 90 };
const NUM = '(\\d+|' + Object.keys(WORDS).join('|') + ')';
const UNIT = '(?:business\\s+|calendar\\s+|working\\s+)?(day|week|month|year)s?';
// "5 years", "five (5) business days"
const LENGTH = '\\b' + NUM + '\\s*(?:\\(\\d+\\)\\s*)?' + UNIT + '\\b';
const value = (n) => (/^\d+$/.test(n) ? Number(n) : WORDS[n.toLowerCase()]);

function lengthOf(period) {
  const m = new RegExp(LENGTH, 'i').exec(String(period || ''));
  return m ? { n: value(m[1]), unit: m[2].toLowerCase() } : null;
}

// Direction of each mention of that length in the text: "before", "after" or null.
function directions(text, len) {
  const re = new RegExp(LENGTH, 'gi');
  const out = [];
  const s = String(text || '').replace(/\s+/g, ' ');
  let m;
  while ((m = re.exec(s))) {
    if (value(m[1]) !== len.n || m[2].toLowerCase() !== len.unit) continue;
    const before = s.slice(Math.max(0, m.index - 25), m.index).toLowerCase();
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 30).toLowerCase();
    if (/^\s*(before|prior to|in advance of|ahead of)\b/.test(after)) out.push('before');
    else if (/\bafter\s*$/.test(before) || /^\s*(after|from|following|of)\b/.test(after)) out.push('after');
    else out.push(null);
  }
  return out;
}

// Without a length of time, the event itself: where the text names it ("the date of this
// approval"), is it after "after" or "following", or after "before" or "prior to"? "From" is left
// out here: "excised from the offset area" is a place, not a time (Tarrawonga condition 11).
// "From" after a length of time ("5 years from the date") is read by the length method above.
const STOP = new Set(['the', 'this', 'that', 'these', 'with', 'from', 'after', 'before', 'prior', 'each', 'every', 'any', 'their', 'which', 'under', 'been', 'being', 'into', 'upon', 'when', 'such', 'person', 'taking', 'action', 'holder']);
const AFTER = /\b(after|(?<!the )following)\b/g;
const BEFORE = /\b(before|prior to|in advance of|ahead of)\b/g;

function eventDirections(text, trigger) {
  const keys = [...new Set(String(trigger || '').toLowerCase().match(/[a-z]{4,}/g) || [])].filter((w) => !STOP.has(w)).slice(0, 4);
  if (!keys.length) return [];
  const need = Math.min(2, keys.length);
  const s = String(text || '').replace(/\s+/g, ' ').toLowerCase();
  const out = [];
  for (const [re, dir] of [[AFTER, 'after'], [BEFORE, 'before']]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(s))) {
      const window = s.slice(m.index + m[0].length, m.index + m[0].length + 60);
      if (keys.filter((k) => window.includes(k)).length >= need) out.push(dir);
    }
  }
  return out;
}

// "ok", "unknown" (no clear mention), or "opposite": the text says the other direction.
export function timingCheck(item, conditionText) {
  // "Before commencement" is a "before" deadline too; its event defaults to commencement.
  const before = item.timing === 'before_event' || item.timing === 'before_commencement';
  if (!before && item.timing !== 'after_event') return 'unknown';
  const said = before ? 'before' : 'after';
  const trigger = item.trigger_event || (item.timing === 'before_commencement' ? 'commencement' : '');
  const verdict = (dirs) => (!dirs.length ? 'unknown' : dirs.every((d) => d !== said) ? 'opposite' : 'ok');
  const len = lengthOf(item.period);
  const byLength = len ? verdict(directions(conditionText, len).filter(Boolean)) : 'unknown';
  if (byLength !== 'unknown') return byLength;
  return verdict(eventDirections(conditionText, trigger));
}
