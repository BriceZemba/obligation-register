// Run tasks a few at a time, to stay quick without flooding the APIs. Pure, no Forge imports.
//
// With a deadline (a Date.now() value), tasks not started by then are not run: their slot gets
// `skipped` instead. A Forge call from the page stops after 25 seconds, so long searches must stop first.
export async function pool(tasks, size = 5, { deadline = Infinity, skipped = undefined, now = Date.now } = {}) {
  const out = new Array(tasks.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, tasks.length) }, async () => {
      while (next < tasks.length) {
        const i = next++;
        out[i] = now() >= deadline ? skipped : await tasks[i]();
      }
    })
  );
  return out;
}
