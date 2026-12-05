// Check that the quote the model returned is really in the condition text. Pure functions.
// The model is asked to quote the clause word for word; this checks it did, so a quote that was
// reworded or invented is flagged on the work item instead of being trusted.

// Same text, different typography: curly quotes, dashes, hyphenated line breaks, spacing, case.
export function normalise(s) {
  return String(s || '')
    .normalize('NFKC')
    .replace(/­/g, '') // soft hyphen
    .replace(/[‘’‚‛′`]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/(\w)-\s*\n\s*(\w)/g, '$1$2') // "envi-\nronment" across a line break
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/\(\s+/g, '(')
    .trim()
    .toLowerCase();
}

// "found": the quote, or each part of it between "..." in order, is in the condition text.
// "notFound": at least one part is not. "none": no quote returned.
export function checkQuote(quote, conditionText) {
  const q = normalise(quote).replace(/^["']+|["']+$/g, '');
  if (!q) return 'none';
  const text = normalise(conditionText);
  const parts = q
    .split(/\s*(?:\.\.\.|…|\[\.\.\.\]|\[…\])\s*/)
    .map((p) => p.replace(/^[,;:.\s]+|[,;:\s]+$/g, '').trim())
    .filter((p) => p.length >= 3);
  if (!parts.length) return 'none';
  let at = 0;
  for (const p of parts) {
    let i = text.indexOf(p, at);
    // A final full stop the model added, or dropped.
    if (i < 0 && p.endsWith('.')) i = text.indexOf(p.slice(0, -1), at);
    if (i < 0) return 'notFound';
    at = i + p.length;
  }
  return 'found';
}
