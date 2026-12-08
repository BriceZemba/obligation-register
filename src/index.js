// Obligation register: read an approval PDF, extract its obligations with the Forge LLM,
// review them, then create one Jira work item per obligation.
import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { Queue } from '@forge/events';
import { kvs } from '@forge/kvs';
import { extractText, getDocumentProxy } from 'unpdf';
import { segmentReport, pagesWithoutText, pageList } from './lib/segment';
import { extractChunk, pickModel } from './lib/extract';
import { guessApproval, issueFields, obligationProperty } from './lib/register';
import { refNumber } from './lib/compliance';
import { REGIONS } from './lib/regions';
import { definedTerms } from './lib/events';
import { editRecord, mergeEdit, originalOf, withEdits } from './lib/edit';
import { CONDITIONS as SAMPLE_CONDITIONS } from './data';
import { draftTable, listApprovals, listSpaces } from './compliance';

const SAMPLE = {
  url: 'https://whitehavencoal.com.au/Documentations/Narrabri%20Mine/Approvals/Environmental%20Protection%20and%20Biodiversity%20Conservation%20(EPBC)/NAR-EPBC%20Approval%202019-8427.pdf',
  approval: { ref: 'EPBC 2019/8427', name: 'Narrabri Underground Mine Stage 3 Extension Project (EPBC 2019/8427)', region: 'AU-NSW' },
};
const CHUNK = 9;
const queue = new Queue({ key: 'extract-queue' });
const resolver = new Resolver();
const newId = (p) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const jiraJson = async (res, what) => {
  if (!res.ok) throw new Error(`${what}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.status === 204 ? {} : res.json();
};
// JQL string literal: quotes and backslashes removed.
const jqlString = (s) => `"${String(s).replace(/["\\]/g, '')}"`;

// Forge storage limits one value to 240 KiB: the conditions of a long document are stored in parts.
const PART = 50000;
async function saveDoc(docId, approval, conditions) {
  const json = JSON.stringify(conditions);
  const parts = Math.max(1, Math.ceil(json.length / PART));
  for (let i = 0; i < parts; i++) await kvs.set(`${docId}:part:${i}`, json.slice(i * PART, (i + 1) * PART));
  await kvs.set(docId, { approval, parts, createdAt: Date.now() });
}
async function loadDoc(docId) {
  const head = await kvs.get(docId);
  if (!head) return null;
  if (head.conditions) return head;
  let json = '';
  for (let i = 0; i < head.parts; i++) json += (await kvs.get(`${docId}:part:${i}`)) || '';
  return { ...head, conditions: JSON.parse(json) };
}

const wrap = (fn) => async (req) => {
  try {
    return await fn(req);
  } catch (e) {
    console.error(e);
    return { error: String(e.message || e) };
  }
};

// ---------- 1. Read the document ----------

resolver.define('listProjects', wrap(async () => {
  const body = await jiraJson(await api.asUser().requestJira(route`/rest/api/3/project/search?maxResults=100&orderBy=name`), 'project search');
  return { projects: body.values.map((p) => ({ key: p.key, name: p.name })) };
}));

resolver.define('listPdfAttachments', wrap(async ({ payload }) => {
  const key = String(payload.issueKey || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(key)) return { error: `"${key}" is not a work item key (expected something like ENV-12).` };
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=attachment,summary`);
  if (res.status === 404) return { error: `Work item ${key} does not exist, or you do not have permission to see it.` };
  const body = await jiraJson(res, `work item ${key}`);
  const pdfs = (body.fields.attachment || []).filter((a) => /pdf/i.test(a.mimeType) || /\.pdf$/i.test(a.filename));
  return { issueKey: key, attachments: pdfs.map((a) => ({ id: a.id, filename: a.filename, size: a.size })) };
}));

async function readPdf(bytes) {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  return { totalPages, pages: text };
}

resolver.define('readDocument', wrap(async ({ payload }) => {
  const t0 = Date.now();
  let pages = null;
  let totalPages = null;
  let conditions;
  let approval;
  let note = null;
  let segNotes = [];
  let scheme = 'flat';
  if (payload.source === 'sample') {
    try {
      const res = await fetch(SAMPLE.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      ({ pages, totalPages } = await readPdf(await res.arrayBuffer()));
      ({ conditions, notes: segNotes, scheme } = segmentReport(pages));
    } catch (e) {
      note = `The public PDF could not be downloaded (${e.message}); the app used its bundled copy of the same conditions.`;
      conditions = SAMPLE_CONDITIONS;
    }
    approval = SAMPLE.approval;
  } else {
    const res = await api.asUser().requestJira(route`/rest/api/3/attachment/content/${payload.attachmentId}`);
    if (!res.ok) throw new Error(`attachment download: HTTP ${res.status}`);
    ({ pages, totalPages } = await readPdf(await res.arrayBuffer()));
    ({ conditions, notes: segNotes, scheme } = segmentReport(pages));
    approval = guessApproval(pages, payload.filename);
  }
  if (!conditions.length) {
    const chars = pages ? pages.join('').trim().length : 0;
    return {
      error: chars < 200
        ? 'No text found in this PDF: it is probably a scanned image. This app reads the text layer of a PDF and does not run OCR. Make a searchable copy first (for example Adobe Acrobat: Scan & OCR, or the free OCRmyPDF), attach it to the work item, then read it again.'
        : 'No conditions found in this PDF.',
    };
  }
  // Terms the approval defines, with the codes of their definition: the compliance table searches
  // them as signs of events ("State development consent" is also written "SSD-7480").
  if (pages) approval = { ...approval, defined: definedTerms(pages.join('\n')) };
  const warnings = [...segNotes];
  const blank = pagesWithoutText(pages);
  if (blank.length) {
    const which = `${blank.length === 1 ? 'Page' : 'Pages'} ${pageList(blank)} of ${pages.length}`;
    warnings.push(`${which} ${blank.length === 1 ? 'has' : 'have'} no text: probably scanned. A cover page or a map does not matter; conditions printed on ${blank.length === 1 ? 'this page' : 'these pages'} are not read. To read them, make a searchable copy with OCR (for example Adobe Acrobat: Scan & OCR, or the free OCRmyPDF) and attach it instead.`);
  }
  for (const c of conditions) {
    if (c.text.length > 8000) warnings.push(`Condition ${c.ref} is unusually long (${c.text.length} characters): the numbering after it may not have been recognised (table layout or scanned pages).`);
  }
  const docId = newId('doc');
  await saveDoc(docId, approval, conditions);
  const summary = {
    docId,
    approval,
    totalPages,
    count: conditions.length,
    scheme,
    firstPage: conditions[0].page,
    lastPage: conditions[conditions.length - 1].page,
    preview: conditions.slice(0, 3).map((c) => ({ ref: c.ref, text: c.text.slice(0, 160) })),
    warnings,
    note,
    ms: Date.now() - t0,
  };
  await kvs.set(`${docId}:summary`, { ...summary, source: payload.source === 'sample' ? 'sample' : 'attachment' });
  return summary;
}));

// ---------- 2. Extract obligations (async queue, one consumer call per chunk) ----------

resolver.define('startExtraction', wrap(async ({ payload, context }) => {
  const doc = await loadDoc(payload.docId);
  if (!doc) throw new Error('document not found; read it again');
  const name = String(payload.approvalName || '').trim();
  if (name) doc.approval = { ...doc.approval, name: name.slice(0, 200) };
  // Public holidays for business-day deadlines: the user's choice in step 2 wins over the guess.
  if (payload.region === 'none' || REGIONS[payload.region]) doc.approval = { ...doc.approval, region: payload.region };
  // The reference may only be in the name the user typed (e.g. a scanned cover page): "EPBC 2009/5003".
  if (!doc.approval.ref) {
    const m = doc.approval.name.match(/EPBC\s*(\d{4})\s*\/\s*(\d{3,5})/i) || doc.approval.name.match(/\bEPR\s*\/\s*([A-Z]{2}\d{4}[A-Z]{2})\b/i);
    const ppc = doc.approval.name.match(/\bPPC\s*\/\s*([AB])\s*\/\s*(\d{5,8})\b/i);
    if (m) doc.approval.ref = m[2] ? `EPBC ${m[1]}/${m[2]}` : `EPR/${m[1].toUpperCase()}`;
    else if (ppc) doc.approval.ref = `PPC/${ppc[1].toUpperCase()}/${ppc[2]}`;
  }
  const model = await pickModel();
  if (!model) throw new Error('no Forge LLM model is available right now; try again later');
  const jobId = newId('job');
  const chunks = [];
  for (let i = 0; i < doc.conditions.length; i += CHUNK) chunks.push(doc.conditions.slice(i, i + CHUNK));
  await kvs.set(`${jobId}:meta`, {
    docId: payload.docId,
    approval: doc.approval,
    model,
    chunks: chunks.length,
    chunkRefs: chunks.map((c) => c.map((x) => x.ref)),
    startedAt: Date.now(),
  });
  const events = chunks.map((c, index) => ({ body: { jobId, index, model, conditions: c } }));
  for (let i = 0; i < events.length; i += 50) await queue.push(events.slice(i, i + 50)); // at most 50 events per push
  if (context?.accountId) await kvs.set(lastKey(context.accountId), { jobId, docId: payload.docId, chunks: chunks.length, model, at: Date.now() });
  return { jobId, chunks: chunks.length, model };
}));

// The page reopens the user's last extraction after a reload, until its work items are created.
const lastKey = (accountId) => `last:${accountId}`;
const LAST_MS = 7 * 24 * 3600 * 1000;
resolver.define('lastJob', wrap(async ({ context }) => {
  if (!context?.accountId) return {};
  const last = await kvs.get(lastKey(context.accountId));
  if (!last || Date.now() - last.at > LAST_MS) return {};
  if (await kvs.get(`${last.jobId}:plan`)) return {};
  const [summary, meta] = await Promise.all([kvs.get(`${last.docId}:summary`), kvs.get(`${last.jobId}:meta`)]);
  if (!summary || !meta) return {};
  return { doc: { ...summary, approval: meta.approval }, job: { jobId: last.jobId, chunks: last.chunks, model: last.model }, at: last.at };
}));

export async function consumer(event) {
  const { jobId, index, model, conditions } = event.body || {};
  if (!jobId) return;
  const t = Date.now();
  let r;
  try {
    r = await extractChunk(model, conditions);
  } catch (e) {
    r = { items: [], usage: null, failedRefs: conditions.map((c) => c.ref), error: String(e.message || e) };
  }
  await kvs.set(`${jobId}:chunk:${index}`, { ...r, ms: Date.now() - t, finishedAt: Date.now() });
}

const sortKey = (i) => refNumber(i.ref) + (i.sub ? i.sub.charCodeAt(0) / 1e5 : 0);
// A batch still missing after the consumer's 15-minute limit will never arrive: report it as failed.
const STALE_MS = 16 * 60 * 1000;

async function loadJob(jobId) {
  const meta = await kvs.get(`${jobId}:meta`);
  if (!meta) throw new Error('extraction job not found');
  const parts = [];
  for (let i = 0; i < meta.chunks; i++) parts.push(await kvs.get(`${jobId}:chunk:${i}`));
  if (Date.now() - meta.startedAt > STALE_MS) {
    parts.forEach((p, i) => {
      if (!p) parts[i] = { items: [], usage: null, failedRefs: meta.chunkRefs?.[i] || [`batch ${i + 1}`], error: 'timed out', finishedAt: Date.now() };
    });
  }
  const done = parts.filter(Boolean);
  const sorted = done.flatMap((p) => p.items).sort((a, b) => sortKey(a) - sortKey(b));
  // Deadline rules a person corrected in the review table replace the model's reading.
  const items = withEdits(withKeys(sorted), await kvs.get(`${jobId}:edits`));
  const usage = done.reduce((s, p) => s + (p.usage?.total_tokens || 0), 0);
  return { meta, done, items, usage, failedRefs: done.flatMap((p) => p.failedRefs || []) };
}

resolver.define('jobStatus', wrap(async ({ payload }) => {
  const { meta, done, items, usage, failedRefs } = await loadJob(payload.jobId);
  const complete = done.length === meta.chunks;
  return {
    chunksDone: done.length,
    chunksTotal: meta.chunks,
    complete,
    model: meta.model,
    approval: meta.approval,
    seconds: done.length ? Math.round((Math.max(...done.map((p) => p.finishedAt)) - meta.startedAt) / 100) / 10 : null,
    tokens: usage,
    failedRefs,
    items: complete ? items : undefined,
  };
}));

// Full text of one condition, shown in the Edit window: the quote alone can leave out the words that set the deadline.
resolver.define('conditionText', wrap(async ({ payload }) => {
  const meta = await kvs.get(`${payload.jobId}:meta`);
  if (!meta) throw new Error('extraction job not found');
  const doc = await loadDoc(meta.docId);
  const text = (doc?.conditions || []).find((c) => c.ref === payload.ref)?.text || '';
  return { text };
}));

// A person corrects a deadline rule, an action or a recipient in the review table. Allowed until the
// work items are created.
resolver.define('editDeadline', wrap(async ({ payload }) => {
  const { jobId, key } = payload;
  if (await kvs.get(`${jobId}:plan`)) throw new Error('the work items are already being created: make the change on the work item itself');
  const { meta, items } = await loadJob(jobId);
  const item = items.find((i) => i.key === key);
  if (!item) throw new Error('obligation not found; extract again');
  const doc = await loadDoc(meta.docId);
  const conditionText = (doc?.conditions || []).find((c) => c.ref === item.ref)?.text;
  const original = originalOf(item);
  const record = editRecord(original, payload, conditionText);
  const edits = (await kvs.get(`${jobId}:edits`)) || {};
  if (record) edits[key] = record;
  else delete edits[key];
  await kvs.set(`${jobId}:edits`, edits);
  return { item: record ? mergeEdit(original, record) : original };
}));

// ---------- 3. Create the register in Jira ----------

async function searchAll(jql, properties) {
  const out = [];
  let nextPageToken;
  do {
    const body = await jiraJson(
      await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ jql, fields: ['summary', 'issuetype'], properties, maxResults: 100, nextPageToken }),
      }),
      'search'
    );
    out.push(...body.issues);
    nextPageToken = body.nextPageToken;
  } while (nextPageToken && out.length < 2000);
  return out;
}

// Stable identity of an obligation inside one approval, used to skip items already in the register.
function withKeys(items) {
  const seen = {};
  return items.map((i) => {
    const base = `${i.ref}|${i.sub}|${i.action}`;
    seen[base] = (seen[base] || 0) + 1;
    return { ...i, key: `${base}|${seen[base]}` };
  });
}

async function bulkCreate(issueUpdates) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/bulk`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ issueUpdates }),
  });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch (e) {
    body = null;
  }
  if (!body || (!res.ok && !Array.isArray(body.errors))) throw new Error(`create work items: HTTP ${res.status} ${text.slice(0, 300)}`);
  return { created: (body.issues || []).map((i) => i.key), errors: body.errors || [] };
}

// Fields some projects leave off their create screen. Without them the work item is still useful.
const OPTIONAL_FIELDS = ['duedate', 'labels'];

// Create work items; those refused only because of an optional field are created again without it.
async function createIssues(issueUpdates) {
  const first = await bulkCreate(issueUpdates);
  const optionalOnly = (e) => {
    const keys = Object.keys(e.elementErrors?.errors || {});
    return keys.length > 0 && keys.every((k) => OPTIONAL_FIELDS.includes(k));
  };
  const retry = first.errors.filter(optionalOnly);
  if (!retry.length) return { created: first.created, errors: first.errors, dropped: [] };
  const dropped = [...new Set(retry.flatMap((e) => Object.keys(e.elementErrors.errors)))];
  const again = await bulkCreate(
    retry.map((e) => {
      const u = issueUpdates[e.failedElementNumber];
      const fields = { ...u.fields };
      for (const k of dropped) delete fields[k];
      return { ...u, fields };
    })
  );
  const errors = first.errors
    .filter((e) => !optionalOnly(e))
    .concat(again.errors.map((e) => ({ ...e, failedElementNumber: retry[e.failedElementNumber]?.failedElementNumber })));
  return { created: [...first.created, ...again.created], errors, dropped };
}

// Work items of this approval already in the chosen space (a second run of the same approval).
async function existingRegister(projectKey, approval) {
  const existing = await searchAll(`project = ${jqlString(projectKey)} AND issue.property[obligation].approval = ${jqlString(approval.ref || approval.name)}`, ['obligation']);
  const keys = new Set(existing.map((i) => i.properties?.obligation?.key).filter(Boolean));
  const parent = existing.find((i) => i.properties?.obligation?.kind === 'approval');
  return { keys, parentKey: parent?.key || null };
}

resolver.define('registerCheck', wrap(async ({ payload }) => {
  if (!payload.projectKey) return { alreadyThere: 0 };
  const { meta, items } = await loadJob(payload.jobId);
  const { keys, parentKey } = await existingRegister(payload.projectKey, meta.approval);
  const newKeys = withKeys(items).filter((i) => !keys.has(i.key)).map((i) => i.key);
  return { projectKey: payload.projectKey, parentKey, alreadyThere: items.length - newKeys.length, inRegister: keys.size, toCreate: newKeys.length, newKeys };
}));

resolver.define('prepareRegister', wrap(async ({ payload }) => {
  const { meta, items } = await loadJob(payload.jobId);
  const approval = meta.approval;
  const projectKey = payload.projectKey;
  if (!projectKey) throw new Error('choose a Jira space');
  const m = await jiraJson(await api.asUser().requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes?maxResults=50`), 'issue types');
  const types = (m.issueTypes || m.values || []).filter((t) => !t.subtask);
  const task = types.find((t) => t.name === 'Task') || types.find((t) => (t.hierarchyLevel ?? 0) === 0) || types[0];
  const epic = types.find((t) => t.name === 'Epic' || t.hierarchyLevel === 1);
  if (!task) throw new Error(`no usable work type in ${projectKey}`);

  const { keys: existingKeys, parentKey: existingParent } = await existingRegister(projectKey, approval);
  let parentKey = existingParent;
  let parentCreated = false;
  if (!parentKey && epic) {
    const r = await createIssues([
      {
        fields: {
          project: { key: projectKey },
          issuetype: { id: epic.id },
          summary: approval.name.slice(0, 254),
          labels: ['approval'],
          description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: `Obligation register for ${approval.name}. One child work item per obligation.` }] }] },
        },
        properties: [{ key: 'obligation', value: { kind: 'approval', approval: approval.ref || approval.name, approvalName: approval.name, region: approval.region || null, defined: approval.defined || [] } }],
      },
    ]);
    if (!r.created.length) throw new Error(`create approval epic: ${JSON.stringify(r.errors[0]?.elementErrors || r.errors[0] || 'refused')}`);
    parentKey = r.created[0];
    parentCreated = true;
  }
  const todo = withKeys(items).filter((i) => !existingKeys.has(i.key));
  await kvs.set(`${payload.jobId}:plan`, { projectKey, issueTypeId: task.id, issueTypeName: task.name, parentKey, todo: todo.map((i) => i.key) });
  return { projectKey, issueType: task.name, parentKey, parentCreated, toCreate: todo.length, alreadyThere: items.length - todo.length };
}));

resolver.define('createBatch', wrap(async ({ payload }) => {
  const plan = await kvs.get(`${payload.jobId}:plan`);
  if (!plan) throw new Error('register plan not found; click Create again');
  const { meta, items } = await loadJob(payload.jobId);
  const doc = await loadDoc(meta.docId);
  const textByRef = Object.fromEntries((doc?.conditions || []).map((c) => [c.ref, c.text]));
  const byKey = Object.fromEntries(withKeys(items).map((i) => [i.key, i]));
  const slice = plan.todo.slice(payload.offset, payload.offset + 20).map((k) => byKey[k]).filter(Boolean);
  if (!slice.length) return { created: [], errors: [] };
  const today = new Date();
  const issueUpdates = slice.map((i) => ({
    fields: issueFields(i, meta.approval, { projectKey: plan.projectKey, issueTypeId: plan.issueTypeId, parentKey: plan.parentKey, conditionText: textByRef[i.ref], today }),
    properties: [{ key: 'obligation', value: { kind: 'obligation', key: i.key, ...obligationProperty(i, meta.approval) } }],
  }));
  const r = await createIssues(issueUpdates);
  return {
    created: r.created,
    errors: r.errors.map((e) => `${slice[e.failedElementNumber]?.ref || '?'}: ${JSON.stringify(e.elementErrors?.errors || e.elementErrors?.errorMessages || e)}`),
    dropped: r.dropped,
    total: plan.todo.length,
  };
}));

// ---------- 4. Draft the annual compliance table ----------

resolver.define('listApprovals', wrap(async () => ({ approvals: await listApprovals() })));
resolver.define('listSpaces', wrap(async () => listSpaces()));
resolver.define('draftComplianceTable', wrap(async ({ payload }) => {
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(new Date(`${s}T00:00:00Z`).getTime());
  if (!isDate(payload.periodStart) || !isDate(payload.periodEnd)) return { error: 'Write the period as two dates, YYYY-MM-DD.' };
  if (payload.periodStart > payload.periodEnd) return { error: 'The period starts after it ends.' };
  return draftTable({ approvalRef: payload.approvalRef, periodStart: payload.periodStart, periodEnd: payload.periodEnd, spaceId: payload.spaceId, site: '' });
}));

export const handler = resolver.getDefinitions();
