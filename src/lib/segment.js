// Split the text of an approval or permit into numbered conditions, without any LLM.
// Input: array of page texts (as returned by unpdf extractText with mergePages: false).
// Output of segmentReport: { scheme, conditions: [{ ref, page, heading, text }], notes: [string] }.
//
// Three readers are tried and the one that finds the most conditions wins:
// - flat: "1) ..." or "1. ..." numbered in sequence (Australian EPBC approvals, 2024 and older
//   formats, including two-column variation tables whose left column, e.g.
//   "Original dated 11/3/2013", ends up on the same line). Tolerates one skipped number
//   and a number repeated by mistake in the source document, and reports both. Inserted
//   conditions "34A.", "34B." are read as their own conditions. Numbering that
//   restarts under "SCHEDULE 2", "SCHEDULE 3"... (NSW development consents) gives refs "S3-12".
//   In variation tables the left column ("Original", "Variation", "dated", "11/3/2013") is
//   removed from the text first, so it does not end up inside the conditions.
// - tiered: "1.1.1 ..." under "1.1 Heading" (UK Environment Agency permits, and SEPA PPC
//   permits in Scotland, whose tables and explanatory notes are left out of the conditions).
// - blocks: when neither finds at least 3 conditions, the text is cut into page blocks so the
//   model can still read it; the app then warns that refs are page blocks, not conditions.

const NOISE = [
  /^OFFICIAL(\s+\d+)?$/i,
  /^Page \d+ of \d+$/i,
  /^\d{1,3}$/,
  /^Department of Climate Change, Energy, the Environment and Water$/i,
  /^DCCEEW\.gov\.au/i,
  /^John Gorton Building/i,
  /^GPO Box/i,
  /^Permit (No|Number):?\s*PPC\/[AB]\/\d+$/i, // SEPA page header
  /^PPC_[AB]_\d+_Permit_schedule$/i, // SEPA page footer
];
const STOP = [/^(part\s+[a-z]\s*[-–]\s*)?definitions\s*$/i, /^(date of\s+)?definitions attached to approval$/i, /^(annexure|attachment)\s+[a-z0-9]+\s*$/i];
const TIERED_STOP = [/^schedule\s+\d+\s*[-–]/i, /^EXPLANATORY NOTES\b/, ...STOP];
// Inside a schedule, a table or a new numbered schedule title ends the condition above it
// (SEPA permits): the table is not part of that condition's text.
const TIERED_PAUSE = [/^Table\s+\d+(\.\d+)?\s*[-–:]/i, /^\d{1,2}\s+[A-Z][A-Z ,&()/-]{3,}$/];
const SUB_ITEM = /^([a-z]|[ivx]+)[.)]\s/;
const SCHEDULE_HEAD = /^SCHEDULE\s+(\d{1,2})$/; // upper case, alone on its line

const clean = (raw) => raw.replace(/\s+/g, ' ').trim();
const isNoise = (s) => !s || NOISE.some((re) => re.test(s));

function isHeading(s) {
  if (s.length < 4 || s.length > 80) return false;
  if (/[.;:,]$/.test(s)) return false;
  const letters = s.replace(/[^A-Za-z]/g, '');
  return letters.length > 3 && letters === letters.toUpperCase();
}

// Find condition number `n` ("12" or "34A") at a line start, or after a left-column fragment
// on the same line.
function findStart(line, n) {
  const re = new RegExp(`(^|\\s)${n}[.)](\\s+(?=[A-Z(])|$)`);
  const m = re.exec(line);
  if (!m) return null;
  const before = line.slice(0, m.index).trim();
  // Text before the number is only allowed if it looks like a table's left column.
  if (before && !/^(original|variation|dated|as varied|\d{1,2}\/\d{1,2}\/\d{2,4}|[\s\d/]|on|the|date|this|instrument|was|signed)+$/i.test(before)) return null;
  return { rest: line.slice(m.index + m[0].length) };
}

// Variation tables: a left column holds "Original" / "Variation", "dated" and a date beside
// each condition. PDF text extraction mixes those words into the condition lines. When the
// layout is recognised, they are removed line by line before reading.
const MARGIN_LINE = /^[.;,]?\s*(original|variation|dated|as varied on|the date this|instrument|was signed|date of|decision|(date of |decision )?conditions attached to approval( decision)?)$/i;
const DATE = /(?<!\d)\d{1,2}\/\d{1,2}\/\d{4}(?!\d)/g;

function marginDates(pages) {
  const lines = pages.flatMap((p) => String(p || '').split('\n').map(clean));
  const tags = lines.filter((s) => /^(original|variation)\b/i.test(s)).length;
  const dated = lines.filter((s) => /^dated\b/i.test(s)).length;
  if (tags < 3 || dated < 3) return null;
  // Dates of the left column: alone on a line, after "dated", or before a condition number.
  const dates = new Set();
  for (const s of lines) {
    const m = /^(?:dated\s+)?(\d{1,2}\/\d{1,2}\/\d{4})(\s+\d{1,3}[A-Z]?[.)](\s|$)|$)/i.exec(s);
    if (m) dates.add(m[1]);
  }
  return dates;
}

function stripMargin(s, dates) {
  if (MARGIN_LINE.test(s)) return '';
  let t = s;
  // A date glued to a word or after a colon ("ecological15/10/2015", "include:11/3/2013").
  t = clean(t.replace(DATE, (d, at) => (dates.has(d) || /[A-Za-z:]/.test(t.charAt(at - 1)) ? ' ' : d)));
  let tag = false;
  for (;;) {
    const m = /^(original|variation|dated)\s+/i.exec(t + ' ');
    if (!m) break;
    if (/^(original|variation)/i.test(m[1])) tag = true;
    t = (t + ' ').slice(m[0].length);
  }
  t = clean(t);
  if (!t) return '';
  // "Original Direct Offsets": a section heading written in the left column's row.
  if (tag && !/^\d/.test(t) && t.length < 60 && !/[.;:,]$/.test(t) && /^[A-Z]/.test(t)) return t.toUpperCase();
  return t;
}

// A line that is mostly symbols: damaged characters in the PDF (e.g. "nAmnnc:.tr:::ttpc:. f'nll...").
// Rules ("_____") and contents lines with dot leaders ("1.2 Scope ........ 3") are not damaged text.
export function isGarbled(line) {
  if (/^[_\-=–—.\s]+$/.test(line)) return false;
  const s = line.replace(/\s*\.{4,}[\s.]*\d*\s*$/, '');
  if (s.length < 30) return false;
  const odd = s.replace(/[A-Za-z0-9\s]/g, '').length;
  return odd / s.length > 0.3 || (/:{3}|\.{5}/.test(s) && odd / s.length > 0.15);
}
const UNREADABLE = '[unreadable text in the PDF]';

function segmentFlat(pages) {
  const conds = [];
  const notes = [];
  let cur = null;
  let heading = '';
  let last = 0; // last condition number read from the document
  let letter = ''; // "A" after "34A.": inserted conditions keep the number and add a letter
  let schedule = ''; // "S3-" under "SCHEDULE 3": numbering restarts in each schedule
  const dates = marginDates(pages);
  const open = (ref, page, rest) => {
    const prev = cur;
    cur = { ref: schedule + ref, page, heading, text: rest };
    // "8." and "9." printed one after the other, then both texts: the first paragraph goes to 8.
    if (prev && !prev.text.trim() && !rest.trim()) cur.waiting = prev;
    conds.push(cur);
    letter = '';
  };
  for (let p = 0; p < pages.length; p++) {
    for (const raw of pages[p].split('\n')) {
      const s = dates ? stripMargin(clean(raw), dates) : clean(raw);
      if (isNoise(s)) continue;
      if (last && STOP.some((re) => re.test(s))) return { conditions: finish(conds), notes };
      const sch = SCHEDULE_HEAD.exec(s);
      if (sch) {
        schedule = `S${sch[1]}-`;
        last = 0;
        cur = null;
        continue;
      }
      let next = findStart(s, last + 1);
      if (next) {
        last += 1;
        open(String(last), p + 1, next.rest);
        continue;
      }
      const nextLetter = letter ? String.fromCharCode(letter.charCodeAt(0) + 1) : 'A';
      next = last && letter < 'Z' ? findStart(s, `${last}${nextLetter}`) : null;
      if (next) {
        open(`${last}${nextLetter}`, p + 1, next.rest);
        letter = nextLetter;
        continue;
      }
      if (last) {
        // One number skipped (e.g. a deleted condition), or a number repeated by mistake.
        next = findStart(s, last + 2);
        if (next) {
          const prev = conds[conds.length - 1];
          if (prev && prev.ref === `${schedule}${last} (second)`) {
            // "25, 25, 27": the repeated number is a misprint for 26 (operators' reports number it 26 too).
            notes.pop();
            prev.ref = `${schedule}${last + 1}`;
            notes.push(`The document prints two conditions ${schedule}${last} and no ${schedule}${last + 1} (page ${prev.page}); the second ${schedule}${last} is read as ${schedule}${last + 1}.`);
          } else {
            notes.push(`Condition ${schedule}${last + 1} was not found: the numbering goes from ${schedule}${last} to ${schedule}${last + 2} (page ${p + 1}). Check whether it was deleted or missed.`);
          }
          last += 2;
          open(String(last), p + 1, next.rest);
          continue;
        }
        next = cur && cur.text.length >= 200 ? findStart(s, last) : null;
        if (next) {
          const ref = `${last} (second)`; // schedule prefix added by open()
          notes.push(`The document numbers two conditions ${schedule}${last} (page ${p + 1}); the second one is kept as "${schedule}${ref}".`);
          open(ref, p + 1, next.rest);
          continue;
        }
      }
      if (isHeading(s)) {
        heading = s.charAt(0) + s.slice(1).toLowerCase();
        continue;
      }
      if (!cur) continue;
      if (cur.waiting && /[.;]$/.test(cur.text.trim()) && /^[A-Z]/.test(s) && !SUB_ITEM.test(s)) {
        const prev = cur.waiting;
        prev.text = cur.text;
        cur.text = s;
        cur.waiting = null;
        notes.push(`Conditions ${prev.ref} and ${cur.ref} are printed with both numbers before their text (page ${cur.page}); the first paragraph is read as ${prev.ref}. Check the split.`);
        continue;
      }
      if (isGarbled(s)) {
        if (!cur.garbled) notes.push(`Condition ${cur.ref} contains unreadable characters on page ${p + 1} (damaged or scanned text). That part is marked ${UNREADABLE}: read it in the PDF.`);
        cur.garbled = true;
        cur.text += ` ${UNREADABLE}`;
        continue;
      }
      cur.text += (SUB_ITEM.test(s) ? '\n' : ' ') + s;
    }
  }
  return { conditions: finish(conds), notes };
}

const TIER_START = /^(\d{1,2})\.(\d{1,2})\.(\d{1,2})\s+(?=[A-Z(“"'])/;
const TIER_HEADING = /^(\d{1,2})\.(\d{1,2})\s+([A-Z][^.;:]{2,78})$/;

// Is [x, y, z] the next condition after [a, b, c], allowing one skipped number at each level?
function follows([a, b, c], [x, y, z]) {
  if (x === a && y === b) return z > c && z <= c + 2;
  if (x === a) return y > b && y <= b + 2 && z === 1;
  return x > a && x <= a + 2 && y === 1 && z === 1;
}

function segmentTiered(pages) {
  const conds = [];
  let cur = null;
  let heading = '';
  let last = null;
  for (let p = 0; p < pages.length; p++) {
    for (const raw of pages[p].split('\n')) {
      const s = clean(raw);
      if (isNoise(s)) continue;
      if (last && TIERED_STOP.some((re) => re.test(s))) return { conditions: finish(conds), notes: [] };
      const m = TIER_START.exec(s);
      if (m) {
        const id = [Number(m[1]), Number(m[2]), Number(m[3])];
        if (last ? follows(last, id) : id[1] === 1 && id[2] === 1) {
          last = id;
          cur = { ref: id.join('.'), page: p + 1, heading, text: s.slice(m[0].length) };
          conds.push(cur);
          continue;
        }
      }
      const h = TIER_HEADING.exec(s);
      if (h) {
        heading = h[3];
        continue;
      }
      if (TIERED_PAUSE.some((re) => re.test(s))) {
        cur = null;
        continue;
      }
      if (cur) cur.text += (SUB_ITEM.test(s) ? '\n' : ' ') + s;
    }
  }
  return { conditions: finish(conds), notes: [] };
}

// Last resort: page blocks of about 3000 characters, cut at line ends.
function segmentBlocks(pages) {
  const conds = [];
  for (let p = 0; p < pages.length; p++) {
    const lines = pages[p].split('\n').map(clean).filter((s) => !isNoise(s));
    let text = '';
    let k = 1;
    const push = () => {
      if (text.trim().length >= 40) conds.push({ ref: `p${p + 1}.${k++}`, page: p + 1, heading: 'Text block (no condition numbers found)', text: text.trim() });
      text = '';
    };
    for (const s of lines) {
      text += (text ? ' ' : '') + s;
      if (text.length >= 3000) push();
    }
    push();
  }
  return conds;
}

export function segmentReport(pages) {
  const flat = segmentFlat(pages);
  const tiered = segmentTiered(pages);
  const best = tiered.conditions.length > flat.conditions.length ? { scheme: 'tiered', ...tiered } : { scheme: 'flat', ...flat };
  if (best.conditions.length >= 3) return best;
  const blocks = segmentBlocks(pages);
  if (!blocks.length) return best;
  return {
    scheme: 'blocks',
    conditions: blocks,
    notes: ['No numbered conditions were recognised ("1)", "1." or "1.1.1"). The document was read as page blocks: work items will cite page blocks (e.g. "p3.1") instead of condition numbers. Check them carefully.'],
  };
}

// Kept for callers and checks that only need the list.
export function segmentConditions(pages) {
  return segmentReport(pages).conditions;
}

function finish(conds) {
  for (const c of conds) {
    c.text = c.text.replace(/[ \t]+/g, ' ').trim();
    delete c.waiting;
  }
  return conds;
}

// Pages with (almost) no text in a PDF that has text elsewhere: scanned images inside a text PDF.
// Conditions on those pages cannot be read without OCR. Returns 1-based page numbers.
export function pagesWithoutText(pages, minChars = 40) {
  const lengths = (pages || []).map((p) => String(p || '').replace(/\s+/g, '').length);
  if (!lengths.some((n) => n >= minChars)) return [];
  return lengths.map((n, i) => (n < minChars ? i + 1 : null)).filter(Boolean);
}

// "3", "3 and 5", "3 to 7, 9": short list of page numbers for a message.
export function pageList(nums) {
  const runs = [];
  for (const n of nums) {
    const last = runs[runs.length - 1];
    if (last && n === last[1] + 1) last[1] = n;
    else runs.push([n, n]);
  }
  const parts = runs.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a} to ${b}`));
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] || '';
}
