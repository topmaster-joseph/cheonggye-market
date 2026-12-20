// 2026-12-20 회장 지시: 내 가게 연결 보류 · 가운데 로그인 계정 같은 중복 표시 삭제 · 마이페이지는 구체적인 버튼으로 한눈에.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const js = readFileSync(new URL('./member.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('./member/index.html', import.meta.url), 'utf8');
const compact = readFileSync(new URL('./cgma-member-compact.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('./cgma-member-compact.css', import.meta.url), 'utf8');

test('내 가게 연결 보류: 승인된 정회원에게 가게 연결·신청 목록·가게 AI 화면을 보이지 않는다', () => {
  assert.match(js, /const STORE_LINK_ON_HOLD=true;/);
  assert.match(js, /if\(STORE_LINK_ON_HOLD\)\{show\('storeCard',false\);show\('claimsCard',false\);show\('serviceCard',false\);show\('memberApprovedCard',true\)/);
  assert.match(html, /id="memberApprovedCard"[\s\S]*?정회원 승인 완료/);
  assert.doesNotMatch(js, /이제 내 가게를 연결하세요/);
});

test('마이페이지 안(프레임): 고른 화면 하나만, 안쪽 탭·가운데 계정 줄·이용 단계 숨김', () => {
  assert.match(compact, /const EMBED=framed&&params\.get\('embed'\)==='my';/);
  assert.match(compact, /if\(EMBED\)\{[\s\S]*?bar\.hidden=true/);
  assert.match(compact, /WANT_ACCOUNTING\?available\.find\(p=>p\.id==='accountingCard'\)/);
  assert.match(css, /html\.cgma-embed-my #accountCard,html\.cgma-embed-my \.progress-shell,html\.cgma-embed-my #memberCompactTabs\{display:none!important\}/);
});

test('따로 연 회원 화면에서 승인된 정회원은 마이페이지 하나로(같은 탭), ?stay=1 은 머문다', () => {
  assert.match(js, /if\(!inFrame\(\)&&!new URLSearchParams\(location\.search\)\.has\('stay'\)\)location\.replace\(mypageUrl\(\)\);/);
  assert.match(js, /\?'my-accounting':'my-member'/);
  assert.match(js, /location\.pathname\.startsWith\('\/cgma\/'\)\?'\/cgma\/my\/':'\/my\/'/);
  for (const v of ['cgma-member-compact.css?v=20261220-yeartabs', '/member.js?v=20261220-glance', 'cgma-member-compact.js?v=20261220-glance']) assert.ok(html.includes(v), v);
});
