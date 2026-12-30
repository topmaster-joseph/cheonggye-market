import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
// 2026-12-15 회장 요청: 사용자 페이지 공통 헤더·촘촘한 화면·가나다 상가명단
test('all user pages share one compact header and stylesheet',()=>{
 for(const p of ['./index.html','./member/index.html','./resource/index.html','./programs/index.html']){const h=read(p);
  assert.match(h,/<header class="header cgma-shared-header"/,p);assert.match(h,/cgma-compact-ui\.css\?v=/,p);
  for(const t of ['상인회 소개','상권지도','일정','공지사항','행사·참여','온라인 소통','회원·가입'])assert.match(h,new RegExp('>'+t+'</a>'),p+' '+t);}
 assert.match(read('./resource/index.html'),/id="resourceBack"/);
});
test('store index: 가나다 tabs, shared search, opens on the map, public data only',()=>{
 const js=read('./cgma-store-index.js'),html=read('./index.html');
 assert.match(html,/id="storeIndex"/);assert.ok(html.indexOf('cgma-store-index.js')>html.indexOf('script.js?v='));
 for(const t of ['ㄱ','ㄴ','ㅎ','A-Z','0-9'])assert.ok(js.includes(`'${t}'`));
 assert.match(js,/0xAC00/);assert.match(js,/getElementById\('mapSearch'\)/);assert.match(js,/selectShop\(i, \{ pan \}\)/);
 assert.doesNotMatch(js,/phone|localStorage|sessionStorage|fetch\(/);
});
test('2026-12-30 상가 목록·자세한 안내·추천은 정회원만, 버튼을 누르면 목록 맨 아래 세부내용, 휴대폰은 지도 핀도 목록에서 펼침',()=>{
 const js=read('./cgma-store-index.js'),css=read('./cgma-compact-ui.css');
 assert.match(js,/const isMember = s => s\?\.m === 'regular';/);assert.match(js,/filter\(x => isMember\(x\.s\)\)/);assert.match(js,/if \(!isMember\(s\)\) return;/);
 assert.doesNotMatch(js,/MEMBER_TABS|준회원'\]/);
 const map=read('./script.js');
 assert.match(map,/const isListedShop=shop=>shop\?\.m==='regular';/);
 assert.match(map,/if\(!s\|\|!mapDetail\|\|!isListedShop\(s\)\)return;/,'자세한 안내');
 for(const use of ['isListedShop(s)&&config.test(s)',"shop.c==='food'&&isListedShop(shop)",'isListedShop(x)&&streetCluster(x)','if(!isListedShop(shop))return null;','listed.map('])assert.ok(map.includes(use),use);
 assert.match(js,/aria-expanded="\$\{x\.i === open\}"/);
 assert.match(js,/class="store-index-detail"/);
 assert.match(js,/buttons\.push\(detailHtml\(open\)\)/,'세부내용은 목록 맨 아래');
 assert.match(js,/source === 'map_pin'\) setTimeout/);
 assert.match(css,/^body\.cgma-user-page #mapDetail\{display:none!important\}$/m);
 assert.match(css,/\.store-index-detail\{grid-column:1\/-1/);
});
test('one copyright line and no leaked .video art on resource cards',()=>{
 const css=read('./cgma-compact-ui.css');
 assert.match(css,/\.ekodi-common-footer:has\(>small\) \.ekodi-footer-copy\{display:none/);
 assert.match(css,/\.resource-card\.video::before,body\.cgma-user-page \.resource-card\.video::after\{display:none/);
});
