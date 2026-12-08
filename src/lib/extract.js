// Turn numbered conditions into atomic obligations with the Forge LLM.
import { chat, list } from '@forge/llm';
import { PROMPT } from '../data';
import { checkQuote, quoteLooksCut } from './quote.js';
import { timingCheck } from './timing.js';

export const ACTIONS = ['limit', 'notify', 'submit', 'publish', 'retain', 'implement', 'monitor', 'prepare', 'comply_external', 'other'];
export const TIMINGS = ['ongoing', 'before_commencement', 'after_event', 'before_event', 'periodic', 'on_request'];
export const RECIPIENTS = ['department', 'minister', 'website', 'none'];

export async function pickModel() {
  const { models } = await list();
  const active = models.filter((m) => m.status === 'active').map((m) => m.model);
  const sonnet = active.filter((m) => /sonnet/i.test(m)).sort().reverse();
  return sonnet[0] || active[0];
}

function parseItems(text) {
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('no JSON list in reply');
  return JSON.parse(text.slice(start, end + 1).replace(/[\u0000-\u001F]+/g, ' '));
}

// Keep only schema values, so a stray model value never reaches Jira.
function clean(item, byRef) {
  const pick = (v, allowed, dflt) => (allowed.includes(String(v || '').toLowerCase()) ? String(v).toLowerCase() : dflt);
  // Refs can be "19", "2.3.1", "S3-12" or "25 (second)": match the input refs, then digits only.
  const raw = String(item.ref || '').trim();
  const digits = (s) => s.replace(/\D/g, '');
  const keys = Object.keys(byRef);
  const ref = byRef[raw] ? raw : keys.find((k) => k.toLowerCase() === raw.toLowerCase()) || keys.find((k) => digits(k) === digits(raw)) || raw;
  const quote = String(item.quote || '').trim().slice(0, 1500);
  const out = {
    ref,
    sub: String(item.sub || '').trim().toLowerCase().slice(0, 8),
    action: pick(item.action, ACTIONS, 'other'),
    timing: pick(item.timing, TIMINGS, 'ongoing'),
    period: String(item.period || '').trim().slice(0, 60),
    trigger_event: String(item.trigger_event || '').trim().slice(0, 200),
    recipient: pick(item.recipient, RECIPIENTS, 'none'),
    conditional: String(item.conditional || '').toLowerCase() === 'yes' ? 'yes' : 'no',
    summary: String(item.summary || '').trim().slice(0, 200),
    quote,
    quoteCheck: checkQuote(quote, byRef[ref]?.text),
    quoteCut: quoteLooksCut(quote),
    page: byRef[ref]?.page || null,
    heading: byRef[ref]?.heading || '',
  };
  // "before" where the condition text says "after", or the reverse: flagged for review.
  out.direction = timingCheck(out, byRef[ref]?.text);
  return out;
}

async function callOnce(model, conditions) {
  const res = await chat({
    model,
    messages: [
      { role: 'system', content: [{ type: 'text', text: PROMPT }] },
      { role: 'user', content: [{ type: 'text', text: JSON.stringify(conditions.map(({ ref, page, heading, text }) => ({ ref, page, heading, text }))) }] },
    ],
    temperature: 0,
    max_completion_tokens: 8000,
  });
  const text = (res.choices?.[0]?.message?.content || []).map((c) => c.text || '').join('');
  try {
    return { items: parseItems(text), usage: res.usage };
  } catch (e) {
    return { items: null, usage: res.usage, error: String(e.message || e) };
  }
}

// One call for the chunk; if the reply is not valid JSON twice, one call per condition.
export async function extractChunk(model, conditions) {
  const byRef = Object.fromEntries(conditions.map((c) => [c.ref, c]));
  const usage = { input_tokens: 0, output_tokens: 0, total_tokens: 0 };
  const add = (u) => Object.keys(usage).forEach((k) => (usage[k] += u?.[k] || 0));
  let r = await callOnce(model, conditions);
  add(r.usage);
  if (!r.items) {
    r = await callOnce(model, conditions);
    add(r.usage);
  }
  const failedRefs = [];
  let items = r.items;
  if (!items) {
    items = [];
    for (const c of conditions) {
      let one = await callOnce(model, [c]);
      add(one.usage);
      if (!one.items) {
        one = await callOnce(model, [c]);
        add(one.usage);
      }
      if (one.items) items.push(...one.items);
      else failedRefs.push(c.ref);
    }
  }
  return { items: items.map((i) => clean(i, byRef)).filter((i) => byRef[i.ref]), usage, failedRefs };
}
