// Is each deadline read in the right direction ("before" or "after" the event)? Compares the
// timing of every obligation of an extraction with the condition text, using the app's own
// check (src/lib/timing.js). No AI.
//
// Inputs: the Forge extraction of Narrabri EPBC 2019/8427 (evidence/scoring/narrabri_pred_forge_sonnet55.json)
// and the condition text the app reads from the same PDF (the bundled sample, src/data.js).
//
// Usage, from the repository root:
//   node evidence/timing_check.mjs .
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const app = path.resolve(process.argv[2] || '.');
const { timingCheck } = await import(pathToFileURL(path.join(app, 'src/lib/timing.js')).href);
const { CONDITIONS } = await import(pathToFileURL(path.join(app, 'src/data.js')).href);
const pred = JSON.parse(readFileSync(path.join(app, 'evidence/scoring/narrabri_pred_forge_sonnet55.json'), 'utf8'));
const items = Array.isArray(pred) ? pred : pred.obligations || pred.items;
const textByRef = Object.fromEntries(CONDITIONS.map((c) => [String(c.ref), c.text]));

const tally = { ok: [], opposite: [], unknown: [] };
for (const i of items) tally[timingCheck(i, textByRef[String(i.ref)])].push(`${i.ref}${i.sub || ''}`);
console.log(`Obligations: ${items.length}`);
console.log(`Direction confirmed by the text: ${tally.ok.length}`);
console.log(`Opposite direction in the text (flagged "check deadline"): ${tally.opposite.length} (${tally.opposite.join(', ') || 'none'})`);
console.log(`No verdict (no "before"/"after" timing, or the text names neither its length of time nor its event): ${tally.unknown.length}`);
for (const i of items.filter((x) => timingCheck(x, textByRef[String(x.ref)]) === 'opposite')) {
  console.log(`\nCondition ${i.ref}${i.sub || ''}: read as ${i.timing}, period "${i.period}", event "${i.trigger_event}"`);
  console.log(`  Text: ${textByRef[String(i.ref)].slice(0, 220)}`);
}
