// Condition reader check (no AI) on approval PDFs, with the same PDF reader as the Forge app.
// Usage, from the repository root: node evidence/segment_check.mjs . path/to/approval.pdf [more.pdf]
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const app = (await import('node:path')).resolve(process.argv[2] || '.');
const require = createRequire(app + '/package.json');
const { extractText, getDocumentProxy } = await import(pathToFileURL(require.resolve('unpdf')).href);
const { segmentReport } = await import(pathToFileURL(app + '/src/lib/segment.js').href);
for (const f of process.argv.slice(3)) {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(f)));
  const { text } = await extractText(pdf, { mergePages: false });
  const r = segmentReport(text);
  const c = r.conditions;
  const name = f.split('/').pop().replace('.pdf', '');
  console.log(name, r.scheme, c.length, 'conditions; notes:', r.notes.length ? r.notes.join(' | ') : 'none', '; pages', c[0]?.page, '-', c.at(-1)?.page, '| last:', JSON.stringify(c.at(-1)?.text.slice(0, 120)));
}
