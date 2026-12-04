// Cloudflare Pages serves index.html for unknown paths (SPA mode) unless a top-level 404.html exists.
// That fallback made /programs/assembly/2026/ show the home page; this guard keeps a real 404 page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

test('top-level 404.html exists so unknown paths are not served the home page', () => {
  assert.ok(existsSync('404.html'), '404.html must exist to disable Pages SPA fallback');
  const html = readFileSync('404.html', 'utf8');
  assert.match(html, /data-cgma-not-found="1"/);
  assert.match(html, /noindex/);
  assert.doesNotMatch(html, /data-cgma-assembly/);
  assert.doesNotMatch(html, /<iframe|getUserMedia|meet\.jit\.si|media-meeting-adapter/);
  assert.doesNotMatch(html, /http-equiv="refresh"|location\.(replace|assign)\(|location\.href\s*=/, 'must not auto-redirect to home');
});

test('assembly page source is present and distinct from the home page', () => {
  const page = readFileSync('programs/assembly/2026/index.html', 'utf8');
  assert.match(page, /data-cgma-assembly="2026"/);
  assert.match(page, /제3회 청계면상인회 정기총회/);
  const js = readFileSync('programs/assembly/2026/assembly.js', 'utf8');
  assert.match(js, /2026년 12월 17일\(목\)/);
  assert.match(js, /'참가신청':signup/);
  // 카메라·마이크·화상회의는 없다. 당일 생중계만 유튜브 embed 주소로 재생한다(2026-12-04 소유자 요청).
  assert.doesNotMatch(page + js, /getUserMedia|meet\.jit\.si/);
  assert.doesNotMatch(page, /<iframe/);
  assert.equal((js.match(/<iframe/g) || []).length, 1);
  assert.match(js, /'https:\/\/www\.youtube\.com\/embed\/'\+id/);
});

test('_redirects has no catch-all rewrite to index.html', () => {
  const lines = readFileSync('_redirects', 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  for (const l of lines) assert.doesNotMatch(l, /^\/\*\s+\/index\.html\s+200/, 'catch-all fallback reintroduces the bug');
});
