import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('정회원 마이페이지에 수입·지출 탭이 공통 헤더·푸터 안에 들어 있다', () => {
  const html = read('member/index.html');
  assert.match(html, /<header class="header cgma-shared-header"/);
  assert.match(html, /<footer data-ekodi-footer><\/footer>/);
  assert.match(html, /id="accountingCard"[\s\S]*id="cgmaAccountingRoot"/);
  assert.ok(html.indexOf('id="accountingCard"') < html.indexOf('</main>'));
  assert.match(html, /member-accounting\.js\?v=/);
  assert.match(read('cgma-member-compact.js'), /\['accountingCard','수입·지출'\]/);
});

test('정회원은 공통 회계 모듈, 그 밖에는 공개 요약만 보여 준다', () => {
  const js = read('member-accounting.js');
  assert.match(js, /cgma-accounting-ui\.js/);
  assert.match(js, /CGMA_ACCOUNTING_MEMBER_REQUIRED/);
  assert.match(js, /\/public-summary\?year=/);
  assert.doesNotMatch(js, /innerHTML/);
  assert.match(js, /get\('tab'\) === 'accounting'/);
});

test('회계 표 글자는 카드 안에서 항상 어두운 색으로 보인다', () => {
  const css = read('cgma-member-compact.css');
  assert.match(css, /\.acc-pub-table th,\.acc-pub-table td\{[^}]*color:#16312a/);
  assert.match(css, /\.accounting-card\{min-width:0;overflow:hidden\}/);
});
