// Signs that an event happened in a reporting period. Pure functions.
//
// An event-driven obligation ("within 10 business days of the approval of the Water Management
// Plan") has no date until someone records the event. Before the compliance table proposes
// "Not triggered (N/A)" for it, the app searches the site's own Jira work items and Confluence
// pages of the period for words of that event, and shows what it finds as signs to check.
// A sign is never treated as the event: the user decides, then starts the clock.

// Event words: one family per kind of event, with the forms people write.
const FAMILIES = [
  ['approval', 'approved', 'approve', 'approves'],
  ['application', 'applied', 'apply', 'applies', 'applying'],
  ['commencement', 'commenced', 'commence', 'commences', 'commencing'],
  ['exceedance', 'exceedances', 'exceeded', 'exceed', 'exceeds'],
  ['incident', 'incidents'],
  ['non-compliance', 'noncompliance', 'non-compliant'],
  ['retirement', 'retired', 'retire', 'retires'],
  ['publication', 'published', 'publish', 'publishes', 'publishing'],
  ['request', 'requested', 'requests'],
  // A change to a consent is written as a change, a modification, a variation or an amendment.
  ['change', 'changes', 'changed', 'modification', 'modifications', 'modified', 'modify', 'modifies', 'modifying', 'variation', 'variations', 'varied', 'amendment', 'amendments', 'amended', 'amend'],
  ['completion', 'completed', 'complete'],
  ['cessation', 'ceased', 'cease', 'ceases'],
  ['proposal', 'proposed', 'propose', 'proposes', 'proposing'],
  ['submission', 'submitted', 'submit', 'submits'],
];
// Events specific enough to search on their own word.
const ALONE = new Set(['incident', 'exceedance', 'non-compliance']);
const FORM = new Map(FAMILIES.flatMap((f) => f.map((w) => [w, f])));
// Words that carry no meaning about which event it is. Generic nouns ("completion of the Action")
// are here too: on a real site they match unrelated pages.
const STOP = new Set(
  ('the a an of to by for from in on under with and or is are be being been was were made each any this that these those its their his her date written formally becoming aware receiving required detecting detected identified final version revised condition conditions ' +
    'action actions activity activities item items matter matters thing things work works task tasks measure measures step steps ' +
    // Words of time and negation ("not occurring within 5 years of"): they say when, not what.
    'not no within after before following prior until since during occur occurs occurring occurred day days week weeks month months year years period periods time times').split(' ')
);

// Words and codes; a code with digits ("B39-B54") is never a search term, but it ends a name.
const words = (s) => String(s || '').match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) || [];
const isCode = (w) => /\d/.test(w);
const bare = (w) => w.replace(/['’]s$/i, '').toLowerCase();

// Terms the approval defines ("State development consent means ... SSD-7480 ..."), with the codes
// their definition gives, so that a search on the term also finds the code people write instead.
// Only terms of two words or more, or with a code, are kept: "Action" alone is too common to search.
// Not the approval's own EPBC number, which is everywhere, nor a postcode ("ACT 2600").
const CODE = /\b(?!EPBC\b)(?!(?:ACT|NSW|VIC|QLD|SA|WA|TAS|NT) \d{4}\b)[A-Z]{2,6}[- ]?\d{3,6}(?:[-/]\d+)?\b/g;
export function definedTerms(text) {
  const out = [];
  let cur = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    const m = line.match(/^([A-Z][A-Za-z0-9’'() -]{1,60}?) means (.*)$/);
    if (m) {
      cur = { term: m[1].trim(), text: m[2] };
      out.push(cur);
    } else if (cur && cur.text.length < 600) cur.text += ` ${line}`;
  }
  return out
    // "Commence the Action or Commencement of the Action means ..." defines two forms of one term.
    .flatMap(({ term, text: def }) => {
      const codes = [...new Set(def.match(CODE) || [])].slice(0, 3);
      return term.split(/ or /).map((t) => ({ term: t.trim(), codes }));
    })
    .filter((d) => d.term.split(' ').length >= 2 || d.codes.length)
    .slice(0, 80);
}

// Search terms for one trigger: the event's word forms, plus what it is about. Null when the
// trigger names no event word, or only a word too common to search alone ("date of this approval").
// With the approval's defined terms, a defined term in the trigger ("commencement of the action",
// "State development consent") is searched as a phrase, together with the codes of its definition.
export function eventTerms(trigger, defined = []) {
  const ws = words(trigger);
  const families = [...new Set(ws.map((w) => FORM.get(w.toLowerCase())).filter(Boolean))];
  if (!families.length) return null;
  const family = [...new Set(families.flat())];
  const lower = String(trigger || '').toLowerCase();
  const hits = (Array.isArray(defined) ? defined : []).filter((d) => new RegExp(`\\b${esc(d.term.toLowerCase())}\\b`).test(lower));
  const definedNames = hits.flatMap((d) => [...(d.term.includes(' ') ? [d.term] : []), ...d.codes]);
  // Names: two or more capitalised words in a row ("Water Management Plan").
  const names = [];
  let run = [];
  for (const w of [...ws, '.']) {
    if (/^[A-Z]/.test(w) && !isCode(w) && !FORM.has(w.toLowerCase())) run.push(w.replace(/['’]s$/, ''));
    else {
      if (run.length >= 2) names.push(run.join(' '));
      run = [];
    }
  }
  if (names.length || definedNames.length) return { event: family, about: [...new Set([...names, ...definedNames])], mode: 'any' };
  const content = ws.map(bare).filter((w) => w.length >= 4 && !isCode(w) && !STOP.has(w) && !FORM.has(w));
  const about = [...new Set(content)].slice(0, 2);
  if (!about.length && !families.some((f) => ALONE.has(f[0]))) return null;
  return { event: family, about, mode: 'all' };
}

const norm = (s) => String(s || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Does a text contain the event and what it is about? Used for checks without a site; the app itself
// asks Jira and Confluence, whose search also matches word stems.
export function matches(terms, text) {
  if (!terms) return false;
  const t = norm(text);
  const has = (w) => new RegExp(`\\b${esc(w.toLowerCase())}`).test(t);
  if (!terms.event.some((f) => new RegExp(`\\b${esc(f)}\\b`).test(t))) return false;
  if (!terms.about.length) return true;
  return terms.mode === 'any' ? terms.about.some(has) : terms.about.every(has);
}

const q = (s) => `"${String(s).replace(/["\\]/g, '')}"`;
const phrase = (s) => (/\s/.test(s) ? `"\\"${String(s).replace(/["\\]/g, '')}\\""` : q(s));
const dayAfter = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

function clause(terms, field) {
  const ev = `(${terms.event.map((f) => `${field} ~ ${q(f)}`).join(' OR ')})`;
  if (!terms.about.length) return ev;
  const ab = terms.about.map((a) => `${field} ~ ${phrase(a)}`).join(terms.mode === 'any' ? ' OR ' : ' AND ');
  return `${ev} AND (${ab})`;
}

// How far before the period the search goes. An event of an earlier year (credits retired in 2024,
// for the 2025 report) still started its clock; pages much older are mostly unrelated.
export const LOOK_BACK_YEARS = 3;
export const lookBackFrom = (periodStart) => `${Number(String(periodStart).slice(0, 4)) - LOOK_BACK_YEARS}${String(periodStart).slice(4, 10)}`;

// Work items created up to the end of the period, and touched in the look-back years, that mention
// the event, outside the register itself (its work items quote the event, and would fill the results).
// The newest come first; the app marks the older ones "before the period".
export function jqlFor(terms, periodStart, periodEnd) {
  return `${clause(terms, 'text')} AND created < ${q(dayAfter(periodEnd))} AND updated >= ${q(lookBackFrom(periodStart))} AND obligationKind IS EMPTY ORDER BY created DESC`;
}

// Title prefix of the app's own Confluence drafts. They quote every event, so they are never a sign.
export const DRAFT_TITLE = 'Compliance table draft';

// Confluence pages created up to the end of the period, and modified in the look-back years, that
// mention the event, except the app's own drafts.
export function cqlFor(terms, periodStart, periodEnd) {
  return `type = page AND ${clause(terms, 'text')} AND created < ${q(dayAfter(periodEnd))} AND lastmodified >= ${q(lookBackFrom(periodStart))} AND title !~ ${q(DRAFT_TITLE)}`;
}

// A sign dated before the period: the event may have happened in an earlier year.
export const beforePeriod = (date, periodStart) => !!date && String(date) < String(periodStart);

// Confluence search does not always apply the title filter above (seen on a live site), so drafts are
// also dropped from the results.
export const isOwnDraft = (title) => String(title || '').trim().toLowerCase().startsWith(DRAFT_TITLE.toLowerCase());
