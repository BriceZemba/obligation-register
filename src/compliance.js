// Draft the annual compliance table from the Jira register and publish it as a Confluence page.
// Used by the global page (resolvers) and by the Rovo agent (action).
import api, { route } from '@forge/api';
import { buildRows, pageStorage, summarise, toConfirm, STATUS } from './lib/compliance';
import { eventTerms, jqlFor, cqlFor, isOwnDraft, beforePeriod, DRAFT_TITLE } from './lib/events';
import { pool } from './lib/pool';

// The sign search stops starting new searches after this time, so that the whole preview stays
// under the 25 seconds Forge allows a call from the page.
const SIGN_SEARCH_MS = 12000;

const json = { Accept: 'application/json', 'Content-Type': 'application/json' };

async function jiraSearch(jql, fields) {
  const out = [];
  let nextPageToken;
  do {
    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ jql, fields, properties: ['obligation'], maxResults: 100, nextPageToken }),
    });
    if (!res.ok) throw new Error(`Jira search failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
    const body = await res.json();
    out.push(...body.issues);
    nextPageToken = body.nextPageToken;
  } while (nextPageToken && out.length < 1000);
  return out;
}

export async function listApprovals() {
  const epics = await jiraSearch('obligationKind = "approval" ORDER BY created DESC', ['summary', 'project']);
  return epics.filter((e) => e.properties?.obligation?.approval).map((e) => ({ ref: e.properties.obligation.approval, name: e.properties.obligation.approvalName || e.fields.summary, epic: e.key, project: e.fields.project?.key, defined: e.properties.obligation.defined || [] }));
}

export async function listSpaces() {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=100&sort=name`, { headers: json });
  if (res.status === 404 || res.status === 403 || res.status === 401) {
    return { error: 'Confluence is not connected to this app on this site. If the site has no Confluence, a site admin adds it (admin.atlassian.com, Apps, Add app, Confluence), then opens the installation link of this app again and ticks Confluence.' };
  }
  if (!res.ok) return { error: `Confluence spaces: HTTP ${res.status}` };
  const body = await res.json();
  return { spaces: (body.results || []).filter((s) => s.status !== 'archived').map((s) => ({ id: s.id, key: s.key, name: s.name })) };
}

async function loadRegister(approvalRef) {
  const issues = await jiraSearch(`obligationKind = "obligation" AND obligationApproval = "${String(approvalRef).replace(/["\\]/g, '')}"`, [
    'summary',
    'status',
    'resolutiondate',
    'duedate',
    'attachment',
    'comment',
    'issuelinks',
  ]);
  return issues.map((i) => {
    const comments = i.fields.comment?.comments || [];
    const human = comments.filter((c) => !/^Clock started:/.test(c.body?.content?.[0]?.content?.[0]?.text || ''));
    const last = human[human.length - 1];
    const text = (last?.body?.content || []).flatMap((p) => (p.content || []).map((t) => t.text || '')).join(' ');
    return {
      key: i.key,
      summary: i.fields.summary.replace(/^\[[^\]]*\]\s*/, ''),
      statusCategory: i.fields.status?.statusCategory?.key,
      statusName: i.fields.status?.name,
      resolved: i.fields.resolutiondate,
      due: i.fields.duedate,
      attachments: (i.fields.attachment || []).map((a) => a.filename),
      comments: human.length,
      lastComment: text,
      links: (i.fields.issuelinks || []).length,
      o: i.properties?.obligation || {},
    };
  });
}

// Signs that an event happened: work items and Confluence pages up to the end of the period that mention it,
// newest first. One from before the period is marked: the event may have started its clock in an earlier year.
// Work items of the register itself (they quote the event) and the app's own drafts are left out.
async function searchSigns(terms, periodStart, periodEnd) {
  const signs = [];
  const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ jql: jqlFor(terms, periodStart, periodEnd), fields: ['summary', 'created'], properties: ['obligation'], maxResults: 10 }),
  });
  if (res.ok) {
    for (const i of (await res.json()).issues || []) {
      if (i.properties?.obligation) continue;
      const date = String(i.fields.created || '').slice(0, 10);
      signs.push({ source: 'Jira', key: i.key, title: i.fields.summary, date, before: beforePeriod(date, periodStart) });
    }
  }
  let confluence = 'ok';
  const cql = cqlFor(terms, periodStart, periodEnd); // route encodes it
  const page = await api.asUser().requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=5`, { headers: json });
  if (page.ok) {
    const body = await page.json();
    for (const r of body.results || []) {
      if (!r.content || isOwnDraft(r.content.title || r.title)) continue;
      const date = String(r.lastModified || '').slice(0, 10);
      signs.push({ source: 'Confluence', title: r.content.title || r.title, date, before: beforePeriod(date, periodStart), url: body._links?.base && r.url ? `${body._links.base}${r.url}` : undefined });
    }
  } else confluence = `HTTP ${page.status}`;
  return { signs: signs.slice(0, 4), confluence };
}

async function addSigns(rows, periodStart, periodEnd, defined) {
  const wanted = new Map();
  for (const r of rows.filter((x) => x.status === 'notTriggered')) {
    for (const t of new Set(r.items.map((it) => it.o.trigger).filter(Boolean))) {
      const terms = eventTerms(t, defined);
      if (terms && !wanted.has(t)) wanted.set(t, terms);
    }
  }
  const keys = [...wanted.keys()];
  const skipped = { signs: [], confluence: 'skipped' };
  const found = await pool(
    keys.map((t) => () => searchSigns(wanted.get(t), periodStart, periodEnd).catch(() => ({ signs: [], confluence: 'error' }))),
    5,
    { deadline: Date.now() + SIGN_SEARCH_MS, skipped }
  );
  const byTrigger = new Map(keys.map((t, i) => [t, found[i].signs]));
  for (const r of rows.filter((x) => x.status === 'notTriggered')) {
    const seen = new Set();
    r.signs = [...new Set(r.items.map((it) => it.o.trigger).filter(Boolean))]
      .flatMap((t) => byTrigger.get(t) || [])
      .filter((x) => (seen.has(x.key || x.title) ? false : seen.add(x.key || x.title)))
      .slice(0, 4);
  }
  const done = found.filter((f) => f !== skipped);
  const failed = done.find((f) => f.confluence !== 'ok');
  return { events: keys.length, searched: done.length, notSearched: keys.length - done.length, confluenceSearch: failed ? failed.confluence : 'ok' };
}

export async function draftTable({ approvalRef, periodStart, periodEnd, spaceId, site }) {
  const approvals = await listApprovals();
  const { defined, ...approval } = approvals.find((a) => a.ref === approvalRef) || { ref: approvalRef, name: approvalRef };
  const issues = await loadRegister(approvalRef);
  if (!issues.length) return { error: `No obligation found in the register for ${approvalRef}.` };
  const rows = buildRows(issues, periodEnd);
  const search = await addSigns(rows, periodStart, periodEnd, defined);
  const counts = summarise(rows);
  const generatedAt = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const result = {
    approval,
    periodStart,
    periodEnd,
    rows: rows.length,
    obligations: issues.length,
    counts: Object.fromEntries(Object.entries(counts).map(([k, v]) => [STATUS[k].label, v])),
    preview: rows.map((r) => ({ condition: r.condition, status: STATUS[r.status].label, keys: r.items.map((i) => i.key).join(', ') })),
    toConfirm: toConfirm(rows),
    signSearch: search,
  };
  if (!spaceId) return result;
  const title = `${DRAFT_TITLE}: ${approval.ref || approval.name}, ${periodStart} to ${periodEnd} (${generatedAt})`.slice(0, 250);
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ spaceId: String(spaceId), status: 'current', title, body: { representation: 'storage', value: pageStorage({ approval, periodStart, periodEnd, rows, site, generatedAt }) } }),
  });
  if (!res.ok) return { ...result, error: `Confluence page creation failed (HTTP ${res.status}): ${(await res.text()).slice(0, 300)}` };
  const page = await res.json();
  return { ...result, page: { id: page.id, title: page.title, url: page._links?.base ? `${page._links.base}${page._links.webui}` : undefined } };
}
