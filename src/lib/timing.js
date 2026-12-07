// Check the direction of a deadline against the condition text, without AI.
// The model sometimes reads "after 5 years from the date of this approval" as "5 years before".
// If every place where the condition text gives the item's period says the opposite direction,
// the item is flagged for review. Pure function.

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

// "ok", "unknown" (no clear mention), or "opposite": the text says the other direction.
export function timingCheck(item, conditionText) {
  if (item.timing !== 'before_event' && item.timing !== 'after_event') return 'unknown';
  const len = lengthOf(item.period);
  if (!len) return 'unknown';
  const dirs = directions(conditionText, len).filter(Boolean);
  if (!dirs.length) return 'unknown';
  const said = item.timing === 'before_event' ? 'before' : 'after';
  return dirs.every((d) => d !== said) ? 'opposite' : 'ok';
}
