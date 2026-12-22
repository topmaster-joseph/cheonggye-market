// 2026-12-20 회장 요청: cgma.or.kr 마이페이지 수입·지출도 「세부내역 열기」로 나가지 않고 연도·총괄표·세부내역을 탭으로 바로.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = name => readFile(new URL('./' + name, import.meta.url), 'utf8');

test('cgma.or.kr 에서도 정회원 회계 모듈(연도 탭·총괄표·세부내역)을 바로 띄운다', async () => {
  const js = await read('member-accounting.js');
  assert.match(js, /const ALIAS_HOSTS = \['cgma\.or\.kr'\];/);
  assert.match(js, /const sameOrigin = location\.origin === ORIGIN \|\| local \|\| ALIAS_HOSTS\.includes\(location\.hostname\);/);
  assert.match(js, /cgma-accounting-ui\.js\?v=accounting-20261221-saving/);
  // cgma.or.kr 의 /storage/ 와 /cgma/ 는 ekodi.kr 로 이어져야 같은 주소로 부를 수 있다.
  const { aliasTarget } = await import('./functions/_shared/cgma-host-alias.js');
  assert.equal(aliasTarget('/storage/api/control/storage/google/cheonggye-accounting', '?year=2027'), 'https://ekodi.kr/storage/api/control/storage/google/cheonggye-accounting?year=2027');
  assert.equal(aliasTarget('/cgma/admin/assets/cgma-accounting-ui.js', '?v=accounting-20261221-saving'), 'https://ekodi.kr/cgma/admin/assets/cgma-accounting-ui.js?v=accounting-20261221-saving');
});

test('공개 요약도 연도 탭 버튼(작년·올해·내년)', async () => {
  const js = await read('member-accounting.js');
  assert.match(js, /for \(const y of \[kstYear\(\) - 1, kstYear\(\), kstYear\(\) \+ 1\]\)/);
  assert.doesNotMatch(js, /el\('select'\)/);
  const css = await read('cgma-member-compact.css');
  assert.match(css, /\.acc-pub-years button\[aria-selected="true"\]\{background:#174e3b/);
  const html = await read('member/index.html');
  assert.match(html, /member-accounting\.js\?v=20261223-readonly/);
  assert.match(html, /cgma-member-compact\.css\?v=20261220-yeartabs/);
});

test('마이페이지(embed=my) 예산안은 관리자라도 읽기만 — 2026-12-23 회장 지시', async () => {
  const js = await read('member-accounting.js');
  assert.match(js, /const inMyPage = new URLSearchParams\(location\.search\)\.get\('embed'\) === 'my';/);
  assert.match(js, /mountCgmaAccounting\(\{ root, getToken: async \(\) => token\(\), viewAs: inMyPage \? 'member' : 'auto' \}\)/);
});
