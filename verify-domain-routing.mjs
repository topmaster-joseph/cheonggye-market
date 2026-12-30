import assert from 'node:assert/strict';
import { onRequest } from './functions/_middleware.js';

async function invoke(url) {
  let nextCalled = false;
  const response = await onRequest({ request: new Request(url), next: async () => { nextCalled = true; return new Response('NEXT'); } });
  return { response, nextCalled };
}

let result = await invoke('https://cgma.ekodi.kr/member?apply=1');
assert.equal(result.response.status, 308);
assert.equal(result.response.headers.get('location'), 'https://cgma.or.kr/member?apply=1');
result = await invoke('https://www.cgma.or.kr/admin?view=1');
assert.equal(result.response.status, 308);
assert.equal(result.response.headers.get('location'), 'https://cgma.or.kr/admin?view=1');
result = await invoke('https://cgma.or.kr/');
assert.equal(result.nextCalled, true);
result = await invoke('https://cheonggye-market.pages.dev/');
assert.equal(result.nextCalled, true);
result = await invoke('https://cgma.ai.ekodi.kr/');
assert.equal(result.response.status, 308);
assert.equal(result.response.headers.get('location'), 'https://ekodi.kr/cgma/marketing');
for (const [from, to] of [
  ['/market-ai?utm=1', '/cgma/marketing?utm=1'], ['/member?apply=1', '/cgma/member?apply=1'],
  ['/client/?ekodi_invite=x', '/cgma/client/?ekodi_invite=x'], ['/market-ai.css', '/cgma/market-ai.css'],
]) {
  result = await invoke('https://cgma.ai.ekodi.kr' + from);
  assert.equal(result.nextCalled, false);
  assert.equal(result.response.headers.get('location'), 'https://ekodi.kr' + to);
}
// The platform reads the paused page straight from Pages: it must never be redirected.
result = await invoke('https://cheonggye-market.pages.dev/market-ai');
assert.equal(result.nextCalled, true);
console.log('CGMA host routing contract OK');
