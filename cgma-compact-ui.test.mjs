import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
// 2026-12-15 회장 요청: 사용자 페이지 공통 헤더·촘촘한 화면·가나다 상가명단
test('all user pages share one compact header and stylesheet',()=>{
 for(const p of ['./index.html','./member/index.html','./resource/index.html','./programs/index.html']){const h=read(p);
  assert.match(h,/<header class="header cgma-shared-header"/,p);assert.match(h,/cgma-compact-ui\.css\?v=/,p);
  for(const t of ['상인회 소개','상권지도','일정','공지·자료','상권소식','행사·참여','온라인 소통','회원·가입'])assert.match(h,new RegExp('>'+t+'</a>'),p+' '+t);}
 assert.match(read('./member/index.html'),/id="memberTopStatus"/);assert.match(read('./resource/index.html'),/id="resourceBack"/);
});
test('store index: 가나다 tabs, shared search, opens on the map, public data only',()=>{
 const js=read('./cgma-store-index.js'),html=read('./index.html');
 assert.match(html,/id="storeIndex"/);assert.ok(html.indexOf('cgma-store-index.js')>html.indexOf('script.js?v='));
 for(const t of ['ㄱ','ㄴ','ㅎ','A-Z','0-9'])assert.ok(js.includes(`'${t}'`));
 assert.match(js,/0xAC00/);assert.match(js,/getElementById\('mapSearch'\)/);assert.match(js,/selectShop\(i, \{ pan \}\)/);
 assert.doesNotMatch(js,/phone|localStorage|sessionStorage|fetch\(/);
});
test('2026-12-19 상가 목록: 정회원·준회원 탭, 버튼을 누르면 그 줄 아래 세부내용, 휴대폰은 지도 핀도 목록에서 펼침',()=>{
 const js=read('./cgma-store-index.js'),css=read('./cgma-compact-ui.css');
 assert.match(js,/const MEMBER_TABS = \[\['regular', '정회원'\], \['associate', '준회원'\]\];/);
 assert.match(js,/role="group" aria-label="회원 구분"/,'셸의 tablist 꾸밈을 피해 group');
 assert.match(js,/aria-expanded="\$\{x\.i === open\}"/);
 assert.match(js,/class="store-index-detail"/);
 assert.match(js,/source === 'map_pin' && narrow\(\)/);
 assert.match(css,/@media\(max-width:860px\)\{body\.cgma-user-page #mapDetail\{display:none!important\}\}/);
 assert.match(css,/\.store-index-detail\{grid-column:1\/-1/);
});
test('one copyright line and no leaked .video art on resource cards',()=>{
 const css=read('./cgma-compact-ui.css');
 assert.match(css,/\.ekodi-common-footer:has\(>small\) \.ekodi-footer-copy\{display:none/);
 assert.match(css,/\.resource-card\.video::before,body\.cgma-user-page \.resource-card\.video::after\{display:none/);
});
