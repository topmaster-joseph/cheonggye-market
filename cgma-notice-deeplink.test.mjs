// /notices/<id> deep links must render the home document even though 404.html disables SPA fallback.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.HTMLRewriter = class { on() { return this; } transform(r) { return r; } };
const { onRequest } = await import('./functions/_middleware.js');

function ctx(path, method = 'GET') {
  const calls = { assets: [], next: 0 };
  return {
    calls,
    request: new Request('https://cgma.or.kr' + path, { method }),
    env: { ASSETS: { fetch: async req => { calls.assets.push(new URL(req.url).pathname); return new Response('<html>home</html>', { status: 200, headers: { 'content-type': 'text/html' } }); } } },
    next: async () => { calls.next++; return new Response('nf', { status: 404, headers: { 'content-type': 'text/html' } }); },
  };
}

test('notice deep link serves the home document with 200', async () => {
  for (const p of ['/notices/1', '/notices/abc/']) {
    const c = ctx(p);
    const res = await onRequest(c);
    assert.equal(res.status, 200, p);
    assert.deepEqual(c.calls.assets, ['/'], p);
    assert.equal(c.calls.next, 0, p);
  }
});

test('other unknown paths still go to Pages (404.html), not the home page', async () => {
  for (const p of ['/notices/1/2', '/no-such-page', '/programs/assembly/2027/']) {
    const c = ctx(p);
    const res = await onRequest(c);
    assert.equal(res.status, 404, p);
    assert.equal(c.calls.assets.length, 0, p);
  }
});

test('non-GET notice requests are not rewritten', async () => {
  const c = ctx('/notices/1', 'POST');
  await onRequest(c);
  assert.equal(c.calls.assets.length, 0);
});
