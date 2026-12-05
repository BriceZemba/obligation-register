// Draft the annual compliance table from the Jira register and publish it as a Confluence page.
// Used by the global page (resolvers) and by the Rovo agent (action).
import api, { route } from '@forge/api';
import { buildRows, pageStorage, summarise, toConfirm, STATUS } from './lib/compliance';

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
  return epics.filter((e) => e.properties?.obligation?.approval).map((e) => ({ ref: e.properties.obligation.approval, name: e.properties.obligation.approvalName || e.fields.summary, epic: e.key, project: e.fields.project?.key }));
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

export async function draftTable({ approvalRef, periodStart, periodEnd, spaceId, site }) {
  const approvals = await listApprovals();
  const approval = approvals.find((a) => a.ref === approvalRef) || { ref: approvalRef, name: approvalRef };
  const issues = await loadRegister(approvalRef);
  if (!issues.length) return { error: `No obligation found in the register for ${approvalRef}.` };
  const rows = buildRows(issues, periodEnd);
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
  };
  if (!spaceId) return result;
  const title = `Compliance table draft: ${approval.ref || approval.name}, ${periodStart} to ${periodEnd} (${generatedAt})`.slice(0, 250);
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ spaceId: String(spaceId), status: 'current', title, body: { representation: 'storage', value: pageStorage({ approval, periodStart, periodEnd, rows, site, generatedAt }) } }),
  });
  if (!res.ok) return { ...result, error: `Confluence page creation failed (HTTP ${res.status}): ${(await res.text()).slice(0, 300)}` };
  const page = await res.json();
  return { ...result, page: { id: page.id, title: page.title, url: page._links?.base ? `${page._links.base}${page._links.webui}` : undefined } };
}
