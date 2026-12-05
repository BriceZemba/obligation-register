// Are the quotes of an extraction really in the approval? Checks every quote against the text of its
// condition with the app's own check (src/lib/quote.js). No AI.
//
// Inputs: the Forge extraction of Narrabri EPBC 2019/8427 (evidence/scoring/narrabri_pred_forge_sonnet55.json)
// and the condition text the app reads from the same PDF (the bundled sample, src/data.js).
//
// Usage, from the repository root:
//   node evidence/quote_check.mjs .
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const app = path.resolve(process.argv[2] || '.');
const { checkQuote } = await import(pathToFileURL(path.join(app, 'src/lib/quote.js')).href);
const { CONDITIONS } = await import(pathToFileURL(path.join(app, 'src/data.js')).href);
const pred = JSON.parse(readFileSync(path.join(app, 'evidence/scoring/narrabri_pred_forge_sonnet55.json'), 'utf8'));
const items = Array.isArray(pred) ? pred : pred.obligations || pred.items;
const textByRef = Object.fromEntries(CONDITIONS.map((c) => [String(c.ref), c.text]));

const tally = { found: [], notFound: [], none: [] };
for (const i of items) tally[checkQuote(i.quote, textByRef[String(i.ref)])].push(`${i.ref}${i.sub || ''}`);
console.log(`Narrabri EPBC 2019/8427, Forge extraction: ${items.length} obligations`);
console.log(`Quote found word for word in its condition: ${tally.found.length} of ${items.length}`);
console.log(`Quote not found (flagged on the work item): ${tally.notFound.length} [${tally.notFound.join(', ')}]`);
console.log(`No quote returned: ${tally.none.length} [${tally.none.join(', ')}]`);
for (const i of items.filter((x) => checkQuote(x.quote, textByRef[String(x.ref)]) === 'notFound')) {
  console.log(`\n${i.ref}${i.sub || ''}: ${i.quote}`);
}

// Control: the check must fail when one word of the quote is changed, as a reworded quote would be.
// The longest word of each quote is replaced by "XXXX"; every altered quote should be "notFound".
let caught = 0;
for (const i of items) {
  const words = String(i.quote).split(/\s+/);
  const longest = words.reduce((a, w, k) => (w.replace(/\W/g, '').length > words[a].replace(/\W/g, '').length ? k : a), 0);
  words[longest] = 'XXXX';
  if (checkQuote(words.join(' '), textByRef[String(i.ref)]) === 'notFound') caught += 1;
}
console.log(`Control, one word changed in each quote: ${caught} of ${items.length} flagged as not found`);
