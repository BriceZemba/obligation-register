import React, { useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  DynamicTable,
  Heading,
  Inline,
  Label,
  Link,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  ProgressBar,
  RadioGroup,
  SectionMessage,
  Select,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { whenText } from '../lib/when';
import { TIMING_CHOICES } from '../lib/edit';
import { ACTION_CHOICES, RECIPIENT_CHOICES } from '../lib/vocab';
import { REGIONS } from '../lib/regions';

const REGION_OPTIONS = [
  ...Object.entries(REGIONS).map(([value, label]) => ({ value, label })),
  { value: 'none', label: 'None of these: weekends only' },
];

// "34(a)": sub-item a of condition 34, distinct from the inserted condition "34A".
const condLabel = (i) => `${i.ref}${i.sub ? `(${i.sub})` : ''}`;

// A call that fails (an error, or Forge stopping it after 25 seconds) becomes an error message,
// so a button never stays on "Building…" with nothing on screen.
const invoke = async (name, payload) => {
  try {
    const r = await bridgeInvoke(name, payload);
    return r ?? { error: `No answer from the app (${name}). Try again.` };
  } catch (e) {
    return { error: `The app did not answer (${name}): ${e?.message || e}. Try again; if it happens again, the request took longer than Forge allows.` };
  }
};

const ACTION_COLOR = {
  limit: 'removed',
  notify: 'inprogress',
  submit: 'inprogress',
  publish: 'new',
  retain: 'default',
  implement: 'success',
  monitor: 'success',
  prepare: 'moved',
  comply_external: 'default',
  other: 'default',
};

// Plain-language deadline rule, consistent with the timing class.
const Step = ({ n, title, children }) => (
  <Stack space="space.100">
    <Heading as="h3">
      {n}. {title}
    </Heading>
    {children}
  </Stack>
);

const Err = ({ msg }) =>
  msg ? (
    <SectionMessage appearance="error">
      <Text>{msg}</Text>
    </SectionMessage>
  ) : null;


const YEAR = new Date().getFullYear();

const ComplianceTable = ({ refresh }) => {
  const [approvals, setApprovals] = useState(null);
  const [approval, setApproval] = useState(null);
  const [spaces, setSpaces] = useState(null);
  const [space, setSpace] = useState(null);
  const [spaceError, setSpaceError] = useState(null);
  const [start, setStart] = useState(`${YEAR}-01-01`);
  const [end, setEnd] = useState(`${YEAR}-12-31`);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const load = async () => {
    const a = await invoke('listApprovals');
    if (a.error) return setError(a.error);
    setError(null);
    setApprovals(a.approvals);
    if (a.approvals.length === 1) setApproval({ value: a.approvals[0].ref, label: a.approvals[0].name });
    const sp = await invoke('listSpaces');
    if (sp.error) setSpaceError(sp.error);
    else setSpaces(sp.spaces);
  };
  useEffect(() => {
    load();
  }, [refresh]); // reloaded after a register is created in step 3

  const run = async (publish) => {
    setBusy(publish ? 'publish' : 'preview');
    setError(null);
    const r = await invoke('draftComplianceTable', { approvalRef: approval.value, periodStart: start, periodEnd: end, spaceId: publish ? space.value : null });
    setBusy(null);
    if (r.error && !r.rows) return setError(r.error);
    if (r.error) setError(r.error);
    setResult(r);
  };

  return (
    <Step n={4} title="Draft the annual compliance table">
      <Text>
        One row per condition (one per lettered limit), as in the compliance reports operators publish. The status is a proposal from Jira data: work item status, attachments, linked items, comments. Review it before publishing.
      </Text>
      <Err msg={error} />
      {!approvals && !error && <Text>Loading the approvals in the register…</Text>}
      {approvals && approvals.length === 0 && <Text>No approval in the register yet: create one with steps 1 to 3.</Text>}
      {approvals && approvals.length > 0 && (
        <Select
          placeholder="Approval"
          value={approval}
          options={approvals.map((a) => ({ value: a.ref, label: `${a.name} (${a.project})` }))}
          onChange={setApproval}
        />
      )}
      <Inline space="space.200">
        <Stack space="space.050">
          <Label labelFor="periodStart">Reporting period from (YYYY-MM-DD)</Label>
          <Textfield id="periodStart" name="periodStart" defaultValue={start} onChange={(e) => setStart(e.target.value)} />
        </Stack>
        <Stack space="space.050">
          <Label labelFor="periodEnd">to (YYYY-MM-DD)</Label>
          <Textfield id="periodEnd" name="periodEnd" defaultValue={end} onChange={(e) => setEnd(e.target.value)} />
        </Stack>
      </Inline>
      {spaceError && <Text>{spaceError}</Text>}
      {spaces && spaces.length === 0 && <Text>No Confluence space yet: create one in Confluence, then reload this page.</Text>}
      {spaces && spaces.length > 0 && (
        <Select placeholder="Confluence space for the draft" value={space} options={spaces.map((x) => ({ value: x.id, label: `${x.name} (${x.key})` }))} onChange={setSpace} />
      )}
      <Inline space="space.100">
        <Button isDisabled={!approval || !!busy} onClick={() => run(false)}>
          {busy === 'preview' ? 'Building…' : 'Preview'}
        </Button>
        <Button appearance="primary" isDisabled={!approval || !space || !!busy} onClick={() => run(true)}>
          {busy === 'publish' ? 'Creating the page…' : 'Create the Confluence page'}
        </Button>
      </Inline>
      {result && (
        <Stack space="space.100">
          <SectionMessage appearance="information">
            <Text>
              {result.rows} rows from {result.obligations} obligations, {result.periodStart} to {result.periodEnd}:{' '}
              {Object.entries(result.counts)
                .map(([k, v]) => `${v} ${k.toLowerCase()}`)
                .join('; ')}
              .
            </Text>
            {result.toConfirm && result.toConfirm.length > 0 && (
              <Text>
                {`${result.toConfirm.length} of them ${result.toConfirm.length > 1 ? 'are' : 'is'} N/A only because no event is recorded in Jira (conditions ${result.toConfirm.map((c) => c.condition).join(', ')}). Check that these events did not happen in the period; for one that did, start its clock and draft again.`}
              </Text>
            )}
            {result.toConfirm &&
              result.toConfirm
                .filter((c) => c.signs && c.signs.length)
                .map((c) => (
                  <Text key={`sign-${c.condition}`}>
                    {`Condition ${c.condition}, possible sign of the event: `}
                    {c.signs.map((x, i) => (
                      <React.Fragment key={`${c.condition}-${i}`}>
                        {i > 0 ? '; ' : ''}
                        {x.source === 'Jira' ? <Link href={`/browse/${x.key}`}>{x.key}</Link> : x.url ? <Link href={x.url}>{x.title}</Link> : x.title}
                        {x.source === 'Jira' ? ` "${x.title}" (${x.date}${x.before ? ', before the period' : ''})` : ` (Confluence, ${x.date}${x.before ? ', before the period' : ''})`}
                      </React.Fragment>
                    ))}
                  </Text>
                ))}
            {result.signSearch && result.signSearch.notSearched > 0 && (
              <Text>{`The search for signs stopped at its time limit: ${result.signSearch.notSearched} of ${result.signSearch.events} events were not searched. Check those by hand.`}</Text>
            )}
            {result.signSearch && !['ok', 'skipped'].includes(result.signSearch.confluenceSearch) && (
              <Text>{`The Confluence search for signs failed (${result.signSearch.confluenceSearch}); the signs above come from Jira only.`}</Text>
            )}
            {result.page && result.page.url && <Link href={result.page.url}>Open the draft in Confluence</Link>}
          </SectionMessage>
          <DynamicTable
            rowsPerPage={10}
            head={{ cells: [{ key: 'c', content: 'Condition' }, { key: 's', content: 'Draft status' }, { key: 'k', content: 'Work items' }] }}
            rows={result.preview.map((r) => ({ key: r.condition, cells: [{ key: 'c', content: r.condition }, { key: 's', content: r.status }, { key: 'k', content: <Inline space="space.100" shouldWrap>{r.keys.split(', ').filter(Boolean).map((k) => <Link key={k} href={`/browse/${k}`}>{k}</Link>)}</Inline> }] }))}
          />
        </Stack>
      )}
    </Step>
  );
};

const regionChoice = (code, guessed) =>
  REGIONS[code] ? { value: code, label: REGIONS[code], guessed } : { value: 'none', label: 'None of these: weekends only', guessed };

const App = () => {
  const [source, setSource] = useState('sample');
  const [issueKey, setIssueKey] = useState('');
  const [attachments, setAttachments] = useState(null);
  const [attachment, setAttachment] = useState(null);
  const [doc, setDoc] = useState(null);
  const [approvalName, setApprovalName] = useState('');
  const [region, setRegion] = useState(null); // { value, label, guessed }
  const [job, setJob] = useState(null);
  const [status, setStatus] = useState(null);
  const [projects, setProjects] = useState(null);
  const [project, setProject] = useState(null);
  const [plan, setPlan] = useState(null);
  const [created, setCreated] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [registers, setRegisters] = useState(0);
  const [editing, setEditing] = useState(null); // { key, ref, label, quote, conditionText, action, recipient, timing, period, trigger_event }
  const [restoredAt, setRestoredAt] = useState(null);
  const [existing, setExisting] = useState(null); // work items of this approval already in the chosen space
  const timer = useRef(null);

  const call = async (name, payload, label) => {
    setBusy(label);
    setError(null);
    const r = await invoke(name, payload);
    setBusy(null);
    if (r && r.error) {
      setError(r.error);
      return null;
    }
    return r;
  };

  useEffect(() => {
    invoke('listProjects').then((r) => (r.error ? setError(r.error) : setProjects(r.projects)));
    // After a page reload, reopen the last extraction whose work items are not created yet.
    invoke('lastJob').then((r) => {
      if (!r || r.error || !r.job) return;
      setSource(r.doc.source || 'sample');
      setDoc(r.doc);
      setApprovalName(r.doc.approval.name);
      setRegion(regionChoice(r.doc.approval.region, false));
      setJob(r.job);
      setRestoredAt(r.at);
      poll(r.job.jobId);
    });
    return () => clearTimeout(timer.current);
  }, []);

  const reset = () => {
    clearTimeout(timer.current);
    setDoc(null);
    setJob(null);
    setStatus(null);
    setPlan(null);
    setCreated(null);
    setRestoredAt(null);
    setExisting(null);
  };

  const findPdfs = async () => {
    const r = await call('listPdfAttachments', { issueKey }, 'find');
    if (r) {
      setAttachments(r.attachments);
      setAttachment(r.attachments.length === 1 ? { value: r.attachments[0].id, label: r.attachments[0].filename } : null);
    }
  };

  const readDoc = async () => {
    reset();
    const filename = (attachments || []).find((a) => a.id === attachment?.value)?.filename;
    const r = await call('readDocument', { source, attachmentId: attachment?.value, filename }, 'read');
    if (r) {
      setDoc(r);
      setApprovalName(r.approval.name);
      setRegion(regionChoice(r.approval.region, true));
    }
  };

  const poll = async (jobId) => {
    const s = await invoke('jobStatus', { jobId });
    if (s.error) return setError(s.error);
    setStatus(s);
    if (!s.complete) timer.current = setTimeout(() => poll(jobId), 3000);
  };

  const extract = async () => {
    clearTimeout(timer.current);
    setStatus(null);
    setPlan(null);
    setCreated(null);
    setRestoredAt(null);
    setExisting(null);
    const r = await call('startExtraction', { docId: doc.docId, approvalName, region: region?.value || 'none' }, 'extract');
    if (r) {
      setJob(r);
      poll(r.jobId);
    }
  };

  const createRegister = async () => {
    setCreated(null);
    const p = await call('prepareRegister', { jobId: job.jobId, projectKey: project.value }, 'prepare');
    if (!p) return;
    setPlan(p);
    const keys = [];
    const errors = [];
    const dropped = new Set();
    for (let offset = 0; offset < p.toCreate; offset += 20) {
      setBusy(`create ${offset}`);
      const r = await invoke('createBatch', { jobId: job.jobId, offset });
      if (r.error) {
        errors.push(r.error);
        break;
      }
      keys.push(...r.created);
      errors.push(...r.errors);
      (r.dropped || []).forEach((f) => dropped.add(f));
      setCreated({ keys: [...keys], errors: [...errors], dropped: [...dropped] });
    }
    setBusy(null);
    setCreated({ keys, errors, dropped: [...dropped] });
    setRegisters((n) => n + 1);
  };

  const chooseProject = async (p) => {
    setProject(p);
    setExisting(null);
    if (!p || !job) return;
    const r = await invoke('registerCheck', { jobId: job.jobId, projectKey: p.value });
    if (r && !r.error && r.projectKey === p.value) setExisting(r);
  };

  const openEdit = (i) => {
    setEditing({ key: i.key, ref: i.ref, label: condLabel(i), quote: i.quote, conditionText: null, action: i.action, recipient: i.recipient || 'none', timing: i.timing, period: i.period || '', trigger_event: i.trigger_event || '' });
    invoke('conditionText', { jobId: job.jobId, ref: i.ref }).then((r) => {
      if (r && !r.error && r.text) setEditing((e) => (e && e.key === i.key ? { ...e, conditionText: r.text } : e));
    });
  };

  const saveEdit = async () => {
    const r = await call('editDeadline', { jobId: job.jobId, key: editing.key, action: editing.action, recipient: editing.recipient, timing: editing.timing, period: editing.period, trigger_event: editing.trigger_event }, 'edit');
    if (!r) return;
    setStatus((s) => ({ ...s, items: s.items.map((x) => (x.key === r.item.key ? r.item : x)) }));
    setEditing(null);
  };

  const items = status?.items || [];
  const counts = items.reduce((m, i) => ({ ...m, [i.action]: (m[i.action] || 0) + 1 }), {});
  const quoteStats = {
    checked: items.filter((i) => i.quoteCheck === 'found' || i.quoteCheck === 'notFound').length,
    found: items.filter((i) => i.quoteCheck === 'found').length,
    notFound: items.filter((i) => i.quoteCheck === 'notFound').length,
    cut: items.filter((i) => i.quoteCheck === 'found' && i.quoteCut).length,
  };
  const opposite = items.filter((i) => i.direction === 'opposite').length;
  const doubtful = (i) => i.quoteCheck === 'notFound' || i.quoteCut;
  const editedCount = items.filter((i) => i.edited).length;
  const canEdit = !plan && !busy;
  const done = !!(created && !busy && created.keys.length > 0);
  const known = existing && project && existing.projectKey === project.value && !plan ? existing : null;
  const isNew = (i) => !!(known && known.alreadyThere > 0 && known.newKeys && known.newKeys.includes(i.key));
  const toCreateCount = known ? known.toCreate : items.length;
  const newLabels = [...new Set(items.filter(isNew).map(condLabel))];
  const newWhere = newLabels.length ? ` (${newLabels.length === 1 ? 'condition' : 'conditions'} ${newLabels.slice(0, 12).join(', ')}${newLabels.length > 12 ? '…' : ''})` : '';
  const extracting = job && status && !status.complete;
  const jql = plan ? `project = "${plan.projectKey}" AND obligationKind = "obligation" ORDER BY duedate ASC, created ASC` : '';

  return (
    <Stack space="space.300">
      <Stack space="space.050">
        <Text>
          Turn an environmental approval into one Jira work item per obligation, each with the quoted clause, its page, its deadline rule and who receives it.
        </Text>
        <Text>Then ask the Obligation Register agent in Rovo what is due, or tell it that an event happened to start the deadline clocks.</Text>
      </Stack>
      <Err msg={error} />

      <Step n={1} title="Choose the approval">
        <RadioGroup
          name="source"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            reset();
          }}
          options={[
            { value: 'sample', label: 'Sample: Narrabri Stage 3 coal mine extension, EPBC 2019/8427 (public PDF, 25 pages)' },
            { value: 'attachment', label: 'A PDF attached to one of your work items' },
          ]}
        />
        {source === 'attachment' && (
          <Inline space="space.100" alignBlock="end">
            <Stack space="space.050">
              <Label labelFor="issueKey">Key of the work item that has the PDF attached</Label>
              <Textfield id="issueKey" name="issueKey" placeholder="e.g. ENV-12" onChange={(e) => setIssueKey(e.target.value)} />
            </Stack>
            <Button isDisabled={!issueKey || !!busy} onClick={findPdfs}>
              Find PDFs
            </Button>
          </Inline>
        )}
        {source === 'attachment' && attachments && attachments.length === 0 && <Text>No PDF attached to {issueKey}. Attach the approval PDF to that work item (paperclip icon), then click Find PDFs again.</Text>}
        {source === 'attachment' && attachments && attachments.length > 0 && (
          <Select
            placeholder="Choose the approval PDF"
            value={attachment}
            options={attachments.map((a) => ({ value: a.id, label: `${a.filename} (${Math.round(a.size / 1024)} KB)` }))}
            onChange={setAttachment}
          />
        )}
        <Box>
          <Button appearance="primary" isDisabled={!!busy || (source === 'attachment' && !attachment)} onClick={readDoc}>
            {busy === 'read' ? 'Reading the PDF…' : 'Read the conditions'}
          </Button>
        </Box>
      </Step>

      {!doc && (
        <Step n={2} title="Extract the obligations">
          <Text>Appears once step 1 has read the conditions.</Text>
        </Step>
      )}
      {doc && (
        <Step n={2} title="Extract the obligations">
          {restoredAt && (
            <SectionMessage appearance="information">
              <Text>{`Reopened your last extraction (started ${new Date(restoredAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}). Your corrections are kept. To start over, read a document again in step 1.`}</Text>
            </SectionMessage>
          )}
          <SectionMessage appearance={doc.warnings.length ? 'warning' : 'information'}>
            <Text>
              {doc.scheme === 'blocks' ? `Read ${doc.count} text blocks` : `Found ${doc.count} numbered conditions`}{doc.totalPages ? ` on pages ${doc.firstPage} to ${doc.lastPage} of ${doc.totalPages}` : ''}, read in {Math.round(doc.ms / 100) / 10} s, without AI.
            </Text>
            {doc.note && <Text>{doc.note}</Text>}
            {doc.warnings.map((w) => (
              <Text key={w}>{w}</Text>
            ))}
          </SectionMessage>
          <Stack space="space.050">
            <Label labelFor="approvalName">Approval name: it names the parent work item of the register, correct it if needed</Label>
            <Textfield id="approvalName" name="approvalName" defaultValue={doc.approval.name} onChange={(e) => setApprovalName(e.target.value)} />
          </Stack>
          <Stack space="space.050">
            <Label labelFor="region">Public holidays for deadlines in business days</Label>
            <Select inputId="region" options={REGION_OPTIONS} value={region} onChange={(o) => setRegion(o && { ...o, guessed: false })} />
            <Text size="small" color="color.text.subtle">
              {region?.value === 'none'
                ? region.guessed
                  ? 'No region found in the document: choose the state or country of the action, or keep weekends only.'
                  : 'Business days skip weekends only, and the work items say so.'
                : region?.guessed
                  ? 'Guessed from the document: change it if the action is elsewhere.'
                  : 'A business day skips weekends and the public holidays of this region.'}
            </Text>
          </Stack>
          <Box>
            <Button appearance="primary" isDisabled={!!busy || extracting} onClick={extract}>
              {busy === 'extract' ? 'Starting…' : `Extract obligations from ${doc.count} ${doc.scheme === 'blocks' ? 'text blocks' : 'conditions'}`}
            </Button>
          </Box>
          {job && status && (
            <Stack space="space.050">
              <ProgressBar value={status.chunksDone / status.chunksTotal} />
              <Text>
                {status.complete
                  ? `Done: ${items.length} obligations in ${status.seconds} s (${status.model}, ${status.tokens.toLocaleString()} tokens).`
                  : `Reading conditions in ${status.chunksTotal} parallel batches: ${status.chunksDone} done… (usually 30 seconds to 2 minutes)`}
              </Text>
              {status.failedRefs.length > 0 && <Text>Could not read conditions {status.failedRefs.join(', ')}: add them by hand.</Text>}
            </Stack>
          )}
        </Step>
      )}

      {!(status && status.complete) && (
        <Step n={3} title="Review, then create the work items">
          <Text>Appears once step 2 has extracted the obligations.</Text>
        </Step>
      )}
      {status && status.complete && (
        <Step n={3} title="Review, then create the work items">
          <Inline space="space.100" shouldWrap>
            {Object.entries(counts).map(([a, n]) => (
              <Inline key={a} space="space.050" alignBlock="center">
                <Lozenge appearance={ACTION_COLOR[a]}>{a.replace('_', ' ')}</Lozenge>
                <Badge>{n}</Badge>
              </Inline>
            ))}
          </Inline>
          {quoteStats.checked > 0 && (
            <Text>
              {quoteStats.notFound === 0
                ? `Every quote (${quoteStats.found} of ${quoteStats.checked}) was found word for word in its condition.`
                : `${quoteStats.found} of ${quoteStats.checked} quotes were found word for word in their condition. ${quoteStats.notFound} were not: they are marked "quote?" in the table and get the label quote-not-found.`}
              {quoteStats.cut > 0 ? ` ${quoteStats.cut} found ${quoteStats.cut === 1 ? 'quote looks' : 'quotes look'} cut short: marked "quote?" too, with the label quote-cut. Read the full condition for ${quoteStats.cut === 1 ? 'it' : 'them'}.` : ''}
            </Text>
          )}
          {opposite > 0 && (
            <Text>
              {`${opposite} ${opposite === 1 ? 'deadline says' : 'deadlines say'} "before" the event where the condition text says "after", or the reverse: marked "check deadline" in the table, with the label check-deadline.`}
            </Text>
          )}
          <Text>Check a few rows in the table below against the approval: each row shows the clause quoted from the PDF under the obligation. If an action, a recipient or a deadline is wrong, click Edit in its row and correct it: the work item will say what the model had read. Then choose the Jira space for the register and create the work items.</Text>
          {editedCount > 0 && <Text>{`${editedCount} ${editedCount === 1 ? 'obligation was' : 'obligations were'} corrected by you: marked "edited", with the label deadline-edited, action-edited or recipient-edited.`}</Text>}
          {projects && projects.length === 0 && <Text>No Jira space on this site: create one first (Spaces, then Create space).</Text>}
          {projects && projects.length > 0 && (
            <Select
              placeholder="Jira space for the register"
              value={project}
              options={projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))}
              onChange={chooseProject}
            />
          )}
          {existing && existing.alreadyThere > 0 && !plan && (
            <SectionMessage appearance="information">
              <Text>
                {existing.toCreate === 0
                  ? `This approval already has a register in ${existing.projectKey}${existing.parentKey ? ` under ${existing.parentKey}` : ''}, and all ${items.length} obligations are already there: nothing new to create.`
                  : `This approval already has a register in ${existing.projectKey}${existing.parentKey ? ` under ${existing.parentKey}` : ''}: ${existing.alreadyThere} of these ${items.length} obligations are already there and will be skipped. ${existing.toCreate === 1 ? 'The other one, marked "new" in the table, will be created' : `The other ${existing.toCreate}, marked "new" in the table, will be created`}${newWhere}. The model can split a condition differently from one run to the next: check ${existing.toCreate === 1 ? 'it' : 'them'} for near-duplicates first.`}
              </Text>
            </SectionMessage>
          )}
          <Box>
            <Button appearance="primary" isDisabled={!project || !!busy || done || toCreateCount === 0} onClick={createRegister}>
              {busy && busy.startsWith('create')
                ? `Creating work items… ${created ? created.keys.length : 0} of ${plan ? plan.toCreate : items.length} (about 2 minutes for 100)`
                : busy === 'prepare'
                  ? 'Checking the space…'
                  : done
                    ? `Created ${created.keys.length} work items`
                    : `Create ${toCreateCount} work ${toCreateCount === 1 ? 'item' : 'items'}`}
            </Button>
          </Box>
          {plan && created && !busy && (
            <SectionMessage appearance={created.errors.length || (created.dropped && created.dropped.length) ? 'warning' : 'success'}>
              <Text>
                Created {created.keys.length} work items in {plan.projectKey}
                {plan.parentKey ? ` under ${plan.parentKey}` : ''}
                {plan.alreadyThere ? `; ${plan.alreadyThere} were already in the register and were skipped` : ''}.
              </Text>
              {created.dropped && created.dropped.length > 0 && (
                <Text>
                  This space does not accept {created.dropped.join(' and ')} when a work item is created: those fields were left empty. The deadline rule is still in each description.
                </Text>
              )}
              {created.errors.length > 5 && <Text>{created.errors.length} work items were refused; the first 5 reasons:</Text>}
              {created.errors.slice(0, 5).map((e) => (
                <Text key={e}>{e}</Text>
              ))}
              <Link href={`/issues/?jql=${encodeURIComponent(jql)}`}>Open the register</Link>
              <Text>Next: click Ask Rovo (top right), choose the Obligation Register agent and ask "What is due in the next 30 days?". Step 4 below drafts the annual compliance table.</Text>
            </SectionMessage>
          )}
          <DynamicTable
            rowsPerPage={15}
            head={{
              cells: [
                { key: 'c', content: 'Cond.' },
                { key: 'p', content: 'Page' },
                { key: 'a', content: 'Action' },
                { key: 's', content: 'Obligation' },
                { key: 'w', content: 'When' },
                { key: 'r', content: 'To' },
              ],
            }}
            rows={items.map((i, n) => ({
              key: `r${n}`,
              cells: [
                {
                  key: 'c',
                  content:
                    doubtful(i) || isNew(i) ? (
                      <Inline space="space.050" shouldWrap>
                        <Text>{condLabel(i)}</Text>
                        {doubtful(i) && <Lozenge appearance="moved">quote?</Lozenge>}
                        {isNew(i) && <Lozenge appearance="new">new</Lozenge>}
                      </Inline>
                    ) : (
                      condLabel(i)
                    ),
                },
                { key: 'p', content: i.page ? String(i.page) : '' },
                { key: 'a', content: <Lozenge appearance={ACTION_COLOR[i.action]}>{i.action.replace('_', ' ')}</Lozenge> },
                {
                  key: 's',
                  content: i.quote ? (
                    <Stack space="space.050">
                      <Text>{i.summary}</Text>
                      <Text size="small" color="color.text.subtle">{`"${i.quote.length > 240 ? `${i.quote.slice(0, 240)}…` : i.quote}"`}</Text>
                    </Stack>
                  ) : (
                    i.summary
                  ),
                },
                {
                  key: 'w',
                  content: (
                    <Inline space="space.050" shouldWrap alignBlock="center">
                      <Text>{whenText(i)}</Text>
                      {i.direction === 'opposite' && <Lozenge appearance="moved">check deadline</Lozenge>}
                      {i.edited && <Lozenge appearance="success">edited</Lozenge>}
                      {canEdit && (
                        <Button appearance="subtle" spacing="compact" onClick={() => openEdit(i)}>
                          Edit
                        </Button>
                      )}
                    </Inline>
                  ),
                },
                { key: 'r', content: i.recipient === 'none' ? '' : i.recipient },
              ],
            }))}
          />
        </Step>
      )}

      <ModalTransition>
        {editing && (
          <Modal onClose={() => setEditing(null)}>
            <ModalHeader>
              <ModalTitle>{`Obligation of condition ${editing.label}`}</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Stack space="space.150">
                <Err msg={error} />
                {editing.conditionText ? (
                  <Stack space="space.050">
                    <Text size="small" weight="bold">{`Full text of condition ${editing.ref}`}</Text>
                    <Text size="small" color="color.text.subtle">{editing.conditionText.length > 3000 ? `${editing.conditionText.slice(0, 3000)}… (read the rest in the PDF)` : editing.conditionText}</Text>
                  </Stack>
                ) : (
                  editing.quote && <Text size="small" color="color.text.subtle">{`"${editing.quote.length > 400 ? `${editing.quote.slice(0, 400)}…` : editing.quote}"`}</Text>
                )}
                <Stack space="space.050">
                  <Label labelFor="editAction">Action</Label>
                  <Select
                    inputId="editAction"
                    value={ACTION_CHOICES.find((c) => c.value === editing.action)}
                    options={ACTION_CHOICES}
                    onChange={(o) => setEditing((e) => ({ ...e, action: o.value }))}
                  />
                </Stack>
                <Stack space="space.050">
                  <Label labelFor="editRecipient">Who receives it</Label>
                  <Select
                    inputId="editRecipient"
                    value={RECIPIENT_CHOICES.find((c) => c.value === editing.recipient)}
                    options={RECIPIENT_CHOICES}
                    onChange={(o) => setEditing((e) => ({ ...e, recipient: o.value }))}
                  />
                </Stack>
                <Stack space="space.050">
                  <Label labelFor="editTiming">Kind of deadline</Label>
                  <Select
                    inputId="editTiming"
                    value={TIMING_CHOICES.find((c) => c.value === editing.timing)}
                    options={TIMING_CHOICES}
                    onChange={(o) => setEditing((e) => ({ ...e, timing: o.value }))}
                  />
                </Stack>
                <Stack space="space.050">
                  <Label labelFor="editPeriod">Length of time, frequency or date (for example: 5 business days, every 12 months, 30 June 2027)</Label>
                  <Textfield id="editPeriod" name="editPeriod" defaultValue={editing.period} onChange={(e) => setEditing((x) => ({ ...x, period: e.target.value }))} />
                </Stack>
                <Stack space="space.050">
                  <Label labelFor="editTrigger">Event that starts it (for example: approval of the Impact Response Plan, commencement of the action)</Label>
                  <Textfield id="editTrigger" name="editTrigger" defaultValue={editing.trigger_event} onChange={(e) => setEditing((x) => ({ ...x, trigger_event: e.target.value }))} />
                </Stack>
                <Text size="small">{`Reads as: ${whenText(editing)}`}</Text>
              </Stack>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button appearance="primary" isDisabled={busy === 'edit'} onClick={saveEdit}>
                {busy === 'edit' ? 'Saving…' : 'Save'}
              </Button>
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>

      <ComplianceTable refresh={registers} />
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
