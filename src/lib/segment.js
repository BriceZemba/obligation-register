// Split the text of an approval or permit into numbered conditions, without any LLM.
// Input: array of page texts (as returned by unpdf extractText with mergePages: false).
// Output of segmentReport: { scheme, conditions: [{ ref, page, heading, text }], notes: [string] }.
//
// Three readers are tried and the one that finds the most conditions wins:
// - flat: "1) ..." or "1. ..." numbered in sequence (Australian EPBC approvals, 2024 and older
//   formats, including two-column variation tables whose left column, e.g.
//   "Original dated 11/3/2013", ends up on the same line). Tolerates one skipped number
//   and a number repeated by mistake in the source document, and reports both. Numbering that
//   restarts under "SCHEDULE 2", "SCHEDULE 3"... (NSW development consents) gives refs "S3-12".
// - tiered: "1.1.1 ..." under "1.1 Heading" (UK Environment Agency permits and similar).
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
];
const STOP = [/^(part\s+[a-z]\s*[-–]\s*)?definitions\s*$/i, /^(annexure|attachment)\s+[a-z0-9]+\s*$/i];
const TIERED_STOP = [/^schedule\s+\d+\s*[-–]/i, ...STOP];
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

// Find condition number `n` at a line start, or after a left-column fragment on the same line.
function findStart(line, n) {
  const re = new RegExp(`(^|\\s)${n}[.)](\\s+(?=[A-Z(])|$)`);
  const m = re.exec(line);
  if (!m) return null;
  const before = line.slice(0, m.index).trim();
  // Text before the number is only allowed if it looks like a table's left column.
  if (before && !/^(original|variation|dated|as varied|\d{1,2}\/\d{1,2}\/\d{2,4}|[\s\d/]|on|the|date|this|instrument|was|signed)+$/i.test(before)) return null;
  return { rest: line.slice(m.index + m[0].length) };
}

function segmentFlat(pages) {
  const conds = [];
  const notes = [];
  let cur = null;
  let heading = '';
  let last = 0; // last condition number read from the document
  let schedule = ''; // "S3-" under "SCHEDULE 3": numbering restarts in each schedule
  const open = (ref, page, rest) => {
    cur = { ref: schedule + ref, page, heading, text: rest };
    conds.push(cur);
  };
  for (let p = 0; p < pages.length; p++) {
    for (const raw of pages[p].split('\n')) {
      const s = clean(raw);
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
      if (cur) cur.text += (SUB_ITEM.test(s) ? '\n' : ' ') + s;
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
  for (const c of conds) c.text = c.text.replace(/[ \t]+/g, ' ').trim();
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
