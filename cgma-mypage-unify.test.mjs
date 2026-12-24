import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('./' + p, import.meta.url), 'utf8');

test('2026-12-19 마이페이지 통일: 회원 화면은 마이페이지 프레임(?embed=my)에서 머리·바닥 없이 본문만', () => {
  const html = read('member/index.html');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.match(head, /<script src="\.\.\/cgma-embed-my\.js\?v=[^"]+"><\/script>/, '머리에서 바로(깜빡임 없이) 판단');
  const js = read('cgma-embed-my.js');
  assert.match(js, /window\.top!==window\.self/);
  assert.match(js, /get\('embed'\)!=='my'/);
  assert.match(js, /a\.target='_top'/, '화면 밖 링크는 바깥 창에서');
  const css = read('cgma-member-compact.css');
  assert.match(css, /html\.cgma-embed-my header\.cgma-shared-header/);
  assert.match(css, /html\.cgma-embed-my \.account-strip \.account-actions/);
});

test('로그인하면 머리 「회원·가입」·하단 「회원」은 마이페이지(/my/)로', () => {
  const js = read('cgma-mypage-nav.js');
  assert.match(js, /a\[data-home-section="member"\],\.cgma-mobile-dock a\.primary-dock/);
  assert.match(js, /a\.textContent='마이페이지'/);
  assert.match(js, /location\.hostname==='cgma\.or\.kr'\|\|location\.hostname==='www\.cgma\.or\.kr'\?'\/my\/':'\/cgma\/my\/'/);
  assert.match(js, /e\.stopImmediatePropagation\(\)/, '홈 구획 전환보다 먼저');
  assert.doesNotMatch(js, /innerHTML/);
  assert.equal((js.match(/localStorage\.setItem/g) || []).length, 1, '저장은 통합 로그인 복귀 처리 한 곳뿐');
  for (const page of ['index.html', 'member/index.html', 'programs/index.html', 'resource/index.html']) assert.match(read(page), /cgma-mypage-nav\.js\?v=/, page);
});
