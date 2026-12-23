// Asks each source the page links to whether it is still there. Not part of `node --test`, because
// it needs the network: run it by hand, or let the weekly workflow run it.
import { SOURCES } from './src/rules.mjs';

// What an answer means. Some sites turn away anything that is not a person's browser, and that says
// nothing about the page, so it is reported but does not count as broken.
export function verdict(status) {
  if (status >= 200 && status < 400) return 'ok';
  if ([401, 403, 405, 406, 429].includes(status) || status >= 500) return 'unsure';
  return 'broken';
}

const browser = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', accept: 'text/html,application/pdf,*/*' };

// The status of a page, or a word for why there was none. A site that refuses HEAD is asked again
// with GET, and a site that does not answer is tried twice.
async function ask(url) {
  for (const method of ['HEAD', 'GET', 'GET']) {
    try {
      const reply = await fetch(url, { method, headers: browser, redirect: 'follow', signal: AbortSignal.timeout(20000) });
      await reply.body?.cancel();
      if (verdict(reply.status) === 'ok' || method === 'GET') return reply.status;
    } catch (error) {
      if (method === 'GET' && error.name !== 'TimeoutError') return error.cause?.code ?? error.name;
    }
  }
  return 'no answer';
}

if (import.meta.main) {
  const found = await Promise.all(Object.entries(SOURCES).map(async ([name, url]) => {
    const status = await ask(url);
    const kind = typeof status === 'number' ? verdict(status) : status === 'ENOTFOUND' ? 'broken' : 'unsure';
    return { name, url, status, kind };
  }));
  for (const kind of ['broken', 'unsure']) {
    for (const x of found.filter((y) => y.kind === kind)) console.log(`${kind.padEnd(7)} ${String(x.status).padEnd(10)} ${x.name}: ${x.url}`);
  }
  const count = (kind) => found.filter((x) => x.kind === kind).length;
  console.log(`${found.length} links: ${count('ok')} there, ${count('unsure')} could not be checked, ${count('broken')} gone.`);
  if (count('broken')) process.exitCode = 1;
}
