// Rovo agent actions over the obligation register. They read and write Jira as the user
// who chats with the agent, so the agent sees only what that user can see.
import api, { route } from '@forge/api';
import { shiftDate } from './lib/deadline';
import { REGIONS, regionOf } from './lib/holidays';
import { draftTable, listApprovals, listSpaces } from './compliance';

const MAX_LIST = 40;
const quoteJql = (s) => `"${String(s).replace(/["\\]/g, '')}"`;
// Text searches (~) reject Lucene operators such as ( ) : ? * + -; they are replaced by spaces.
const quoteText = (s) => quoteJql(String(s).replace(/[+\-&|!(){}[\]^~*?:\\/"]/g, ' ').replace(/\s+/g, ' ').trim());
const truthy = (v) => v === true || /^(true|yes|1)$/i.test(String(v || ''));
// "EPBC 2019/8427", "2019/8427" or a UK permit number "EPR/AP3441QF"; null when none.
function approvalRef(text) {
  const s = String(text || '');
  const epbc = s.match(/(\d{4})\s*\/\s*(\d{3,5})/);
  if (epbc) return `EPBC ${epbc[1]}/${epbc[2]}`;
  const epr = s.match(/\b(?:EPR\s*\/\s*)?([A-Z]{2}\d{4}[A-Z]{2})\b/i);
  return epr ? `EPR/${epr[1].toUpperCase()}` : null;
}

async function search(jql, max = 100) {
  const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql, maxResults: max, fields: ['summary', 'duedate', 'assignee', 'status'], properties: ['obligation'] }),
  });
  if (!res.ok) throw new Error(`Jira search failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
  const body = await res.json();
  return { issues: body.issues || [], more: !!body.nextPageToken };
}

function row(i, site) {
  const o = i.properties?.obligation || {};
  return {
    key: i.key,
    url: site ? `${site}/browse/${i.key}` : undefined,
    approval: o.approval,
    approvalName: o.approvalName,
    condition: `${o.condition || ''}${o.sub ? `(${o.sub})` : ''}`,
    page: o.page,
    obligation: i.fields.summary.replace(/^\[[^\]]*\]\s*/, ''),
    action: o.action,
    timing: o.timing,
    deadlineRule: [o.period, o.trigger && `${o.timing === 'after_event' ? 'after' : o.timing === 'before_event' || o.timing === 'before_commencement' ? 'before' : 'from'} ${o.trigger}`].filter(Boolean).join(' ') || o.timing,
    recipient: o.recipient,
    onlyIf: o.conditional === 'yes',
    due: i.fields.duedate || null,
    owner: i.fields.assignee?.displayName || null,
    status: i.fields.status?.name,
  };
}

// The site's address, for links to work items. Rovo gives it when the chat is opened from Jira or
// Confluence; in the full-page Rovo chat it does not, so it is read from a Confluence reply
// (_links.base, the same source as the draft page's link; no extra permission). Without it the
// agent was writing placeholder links ("your-jira-instance.atlassian.net").
async function siteOf(payload) {
  const url = payload?.context?.jira?.url || payload?.context?.confluence?.url;
  if (url) return new URL(url).origin;
  try {
    const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=1`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return undefined;
    const base = (await res.json())._links?.base;
    return base ? new URL(base).origin : undefined;
  } catch (e) {
    return undefined;
  }
}

const OPEN = 'obligationKind = "obligation" AND statusCategory != Done';

// Approvals present in a result, with how many of the result's obligations each one has.
function approvalsIn(issues) {
  const m = new Map();
  for (const i of issues) {
    const o = i.properties?.obligation || {};
    const k = o.approval || '(none)';
    const e = m.get(k) || { approval: k, name: o.approvalName || k, count: 0 };
    e.count += 1;
    m.set(k, e);
  }
  return [...m.values()];
}

// ---------- find-obligations (GET) ----------
export async function findObligations(payload) {
  try {
    const parts = [OPEN];
    if (payload.approval) {
      const ref = approvalRef(payload.approval);
      parts.push(ref ? `obligationApproval = ${quoteJql(ref)}` : `obligationApprovalName ~ ${quoteText(payload.approval)}`);
    }
    if (payload.action) parts.push(`obligationAction = ${quoteJql(String(payload.action).toLowerCase().replace(/\s+/g, '_'))}`);
    if (payload.recipient) parts.push(`obligationRecipient = ${quoteJql(String(payload.recipient).toLowerCase())}`);
    if (payload.onlyIf === 'yes' || payload.onlyIf === 'no') parts.push(`obligationConditional = ${quoteJql(payload.onlyIf)}`);
    if (payload.condition) {
      // "condition 2a" or "2(a)" is stored as condition "2", sub "a"; "34A" (capital) is a condition of its own.
      const c = String(payload.condition).replace(/^(condition|cond\.?|c\.)\s*/i, '').trim().replace(/^(\d+)\s*(?:\([a-z]\)|[a-z])$/, '$1');
      parts.push(`obligationCondition = ${quoteJql(c)}`);
    }
    if (truthy(payload.unownedOnly)) parts.push('assignee is EMPTY');
    if (payload.text && quoteText(payload.text) !== '""') parts.push(`text ~ ${quoteText(payload.text)}`);
    const jql = `${parts.join(' AND ')} ORDER BY duedate ASC, key ASC`;
    const { issues, more } = await search(jql);
    const site = await siteOf(payload);
    const approvals = approvalsIn(issues);
    const result = {
      count: issues.length + (more ? '+' : ''),
      shown: Math.min(issues.length, MAX_LIST),
      approvals,
      obligations: issues.slice(0, MAX_LIST).map((i) => row(i, site)),
      jql,
    };
    if (!payload.approval && approvals.length > 1) {
      // Several approvals and the question named none: the agent asks which one before listing.
      let inRegister = [];
      try {
        inRegister = (await listApprovals()).map(({ ref, name, project }) => ({ approval: ref, name, project }));
      } catch (e) {
        inRegister = [];
      }
      result.askWhichApproval = true;
      result.approvalsInRegister = inRegister; // most recently added first
      result.note = `These results mix ${approvals.length} approvals and the question named none. Ask the user which approval they mean (most recently added first), unless they asked about all approvals.`;
    }
    return result;
  } catch (e) {
    return { error: String(e.message || e) };
  }
}

// ---------- due-soon (GET) ----------
export async function dueSoon(payload) {
  try {
    const days = Math.max(1, Math.min(365, Number(payload.days) || 30));
    const site = await siteOf(payload);
    const [due, waiting, unowned] = await Promise.all([
      search(`${OPEN} AND duedate <= ${days}d ORDER BY duedate ASC`),
      search(`${OPEN} AND duedate is EMPTY AND obligationTiming in ("after_event", "before_event")`, 1),
      search(`${OPEN} AND assignee is EMPTY`, 1),
    ]);
    const today = new Date().toISOString().slice(0, 10);
    const rows = due.issues.map((i) => row(i, site));
    return {
      today,
      windowDays: days,
      approvals: approvalsIn(due.issues),
      overdue: rows.filter((r) => r.due < today),
      dueInWindow: rows.filter((r) => r.due >= today),
      moreThanShown: due.more,
      note: 'Obligations that start with an event (for example "within 5 business days after approval of a plan") have no due date until someone records the event with the start-clock action.',
      obligationsWaitingForAnEvent: waiting.issues.length > 0,
      unownedOpenObligationsExist: unowned.issues.length > 0,
    };
  } catch (e) {
    return { error: String(e.message || e) };
  }
}

// ---------- start-clock (UPDATE) ----------
const adfComment = (text) => ({ body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } });

export async function startClock(payload) {
  try {
    const eventDate = String(payload.eventDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return { error: 'eventDate must be YYYY-MM-DD.' };
    const event = String(payload.eventDescription || 'the triggering event').slice(0, 200);
    const keys = String(payload.issueKeys || '')
      .toUpperCase()
      .split(/[\s,;]+/)
      .filter((k) => /^[A-Z][A-Z0-9_]+-\d+$/.test(k))
      .slice(0, 25);
    if (!keys.length) return { error: 'Give the work item keys of the obligations, for example "ENV-48, ENV-49". Use find-obligations first.' };
    // One read per key: a JQL "key in (...)" fails whole when one key does not exist.
    const issues = [];
    for (const k of [...new Set(keys)]) {
      const res = await api.asUser().requestJira(route`/rest/api/3/issue/${k}?fields=summary&properties=obligation`);
      if (res.ok) issues.push(await res.json());
    }
    const results = [];
    for (const i of issues) {
      const o = i.properties?.obligation;
      if (!o || o.kind !== 'obligation') {
        results.push({ key: i.key, updated: false, reason: 'not an obligation of the register' });
        continue;
      }
      const given = /^\d{4}-\d{2}-\d{2}$/.test(String(payload.dueDate || '').trim()) ? String(payload.dueDate).trim() : null;
      if (!given && !['after_event', 'before_event'].includes(o.timing)) {
        results.push({ key: i.key, updated: false, reason: `timing is "${o.timing}", not tied to an event; give the deadline set by the request as dueDate` });
        continue;
      }
      // Work items made before regions were stored: guess from the approval name; unknown means weekends only.
      const region = o.region || regionOf(o.approvalName) || 'unknown';
      const due = given || shiftDate(eventDate, o.period, o.timing === 'before_event' ? -1 : 1, region);
      if (!due) {
        results.push({ key: i.key, updated: false, reason: `period "${o.period || 'none'}" is not a number of days, business days, weeks, months or years; give the deadline as dueDate` });
        continue;
      }
      const put = await api.asUser().requestJira(route`/rest/api/3/issue/${i.key}`, {
        method: 'PUT',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { duedate: due } }),
      });
      if (!put.ok) {
        results.push({ key: i.key, updated: false, reason: `Jira refused the update (HTTP ${put.status})` });
        continue;
      }
      const rule = given ? 'deadline set by the request' : `${o.period} ${o.timing === 'before_event' ? 'before' : 'after'} the event`;
      const holidayNote = !/business|working/i.test(o.period || '') || given
        ? ''
        : REGIONS[region]
          ? ` Business days skip weekends and public holidays of ${REGIONS[region]}.`
          : ' Business days skip weekends only (no public holiday list for this region); check local holidays.';
      await api.asUser().requestJira(route`/rest/api/3/issue/${i.key}/comment`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(adfComment(`Clock started: ${event} on ${eventDate}. Due ${due} (${rule}, condition ${o.condition}${o.sub ? `(${o.sub})` : ''}).${holidayNote}`)),
      });
      await api.asUser().requestJira(route`/rest/api/3/issue/${i.key}/properties/obligation`, {
        method: 'PUT',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...o, clock: { eventDate, event, due } }),
      });
      results.push({ key: i.key, updated: true, due, rule, region, condition: `${o.condition}${o.sub ? `(${o.sub})` : ''}` });
    }
    const missing = keys.filter((k) => !issues.some((i) => i.key === k));
    return { eventDate, event, results, notFound: missing };
  } catch (e) {
    return { error: String(e.message || e) };
  }
}

// ---------- draft-compliance-table (CREATE) ----------
export async function draftComplianceTable(payload) {
  try {
    const year = new Date().getUTCFullYear();
    const periodStart = /^\d{4}-\d{2}-\d{2}$/.test(payload.periodStart || '') ? payload.periodStart : `${year}-01-01`;
    const periodEnd = /^\d{4}-\d{2}-\d{2}$/.test(payload.periodEnd || '') ? payload.periodEnd : `${year}-12-31`;
    const approvals = await listApprovals();
    const wanted = String(payload.approval || '');
    const ref = approvalRef(wanted);
    const approval = approvals.find((a) => (ref ? a.ref === ref : a.name.toLowerCase().includes(wanted.toLowerCase())));
    if (!approval) return { error: `No approval matching "${wanted}". Approvals in the register: ${approvals.map((a) => a.name).join('; ')}` };
    let spaceId = null;
    let spaceNote;
    if (payload.spaceKey) {
      const sp = await listSpaces();
      if (sp.error) spaceNote = sp.error;
      else {
        const s = sp.spaces.find((x) => x.key.toLowerCase() === String(payload.spaceKey).toLowerCase() || x.name.toLowerCase() === String(payload.spaceKey).toLowerCase());
        if (s) spaceId = s.id;
        else spaceNote = `No Confluence space "${payload.spaceKey}". Spaces: ${sp.spaces.map((x) => `${x.name} (${x.key})`).join(', ')}`;
      }
    }
    const r = await draftTable({ approvalRef: approval.ref, periodStart, periodEnd, spaceId, site: '' });
    // Compact list of every row grouped by draft status, so the agent can answer about any condition.
    const byStatus = {};
    for (const row of r.preview || []) (byStatus[row.status] ||= []).push(`${row.condition} (${row.keys})`);
    const { preview, toConfirm: confirm, ...rest } = r;
    // Conditions proposed N/A only because no event is in Jira: the agent asks the user about each event.
    const when = (x) => `${x.date}${x.before ? ', before the period' : ''}`;
    const sign = (x) => (x.source === 'Jira' ? `${x.key} "${x.title}" (${when(x)})` : `Confluence page "${x.title}" (${when(x)})`);
    const eventsToConfirm = (confirm || []).map((c) => `${c.condition}: ${c.events.join('; ') || 'event not named'}${c.signs?.length ? `. Possible sign of the event: ${c.signs.map(sign).join('; ')}` : ''}`);
    return { ...rest, rowsByStatus: byStatus, eventsToConfirm, spaceNote };
  } catch (e) {
    return { error: String(e.message || e) };
  }
}
