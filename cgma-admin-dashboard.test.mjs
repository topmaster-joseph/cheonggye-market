import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const html=await fs.readFile(new URL('./admin/index.html',import.meta.url),'utf8');
const css=await fs.readFile(new URL('./admin-control.css',import.meta.url),'utf8');
const js=await fs.readFile(new URL('./admin-dashboard.js',import.meta.url),'utf8');

test('CGMA retains only three administrator oversight groups and delegates daily edits to the public page',()=>{
  for(const label of ['심사·승인','운영 감독','사이트 설정'])assert.match(html,new RegExp('>'+label+'<'));
  for(const group of ['review','oversight','settings'])assert.match(html,new RegExp('data-admin-tab="'+group+'"'));
  assert.doesNotMatch(html,/id="quickAddMerchant"|id="quickAddNotice"|id="addNoticeBtn"/);
  assert.match(html,/id="openNoticeBoard"/);
  assert.doesNotMatch(html,/id="noticeAdminForm"|id="noticeAdminList"/);
  assert.match(html,/cgma-embedded-workbench/);
  assert.match(html,/admin-dashboard\.js\?v=20261205-layout-v2/);
  assert.match(html,/id="adminSubtabs"/);
  assert.match(html,/admin-navigation\.css\?v=20261206-embedded-v5/);
  assert.doesNotMatch(js,/quickAddNotice|addNoticeBtn/);
  assert.match(js,/show\(panels\.includes\(embeddedId\)\?embeddedId:null\)/);
});

test('public content sections authenticate via the current server gate before displaying management actions',async()=>{
  const [home,inline,style,survey,festival,coupon]=await Promise.all([
    fs.readFile(new URL('./index.html',import.meta.url),'utf8'),
    fs.readFile(new URL('./cgma-inline-management.js',import.meta.url),'utf8'),
    fs.readFile(new URL('./cgma-inline-management.css',import.meta.url),'utf8'),
    fs.readFile(new URL('./ai-education/index.html',import.meta.url),'utf8'),
    fs.readFile(new URL('./festival/2026/apply/index.html',import.meta.url),'utf8'),
    fs.readFile(new URL('./festival/2026/coupon/index.html',import.meta.url),'utf8')
  ]);
  assert.match(inline,/api\/admin-session/);
  assert.match(inline,/res\.ok&&grant\.allowed===true/);
  assert.match(inline,/if\(res\.ok&&grant\.allowed===true\)render\(\)/);
  assert.match(inline,/api\.origin!==location\.origin/);
  assert.match(inline,/sessionStorageKey='sb-renzehysxirjilvdxacv-auth-token'/);
  assert.match(inline,/window\.addEventListener\('storage'/);
  assert.match(inline,/cgma-management-overlay/);
  assert.match(style,/\.cgma-management-overlay\[hidden\]\{display:none!important\}/);
  assert.doesNotMatch(home,/id="adminNav"/); // CGMA-HEADER-UNIFY-001: 관리는 마이페이지 「사이트관리」
  for(const page of [home,survey,festival,coupon]){
    assert.match(page,/cgma-inline-management\.js/);
    assert.match(page,/cgma-inline-management\.css/);
    const sdkIndex=page.indexOf('@supabase/supabase-js@2');
    if(sdkIndex!==-1) assert.ok(sdkIndex<page.indexOf('cgma-inline-management.js'));
  }
  assert.doesNotMatch(survey, /cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2/);
  assert.match(survey, /src="\.\/app\.js"/);
  assert.match(survey, /id="adminStatsLink" hidden/);

});

test('desktop sidebar is fixed and never scrolls',()=>{
  assert.match(css,/@media\(min-width:801px\)[\s\S]*?\.admin-side\{position:fixed!important;[\s\S]*?height:100dvh!important;overflow:hidden!important/);
  assert.match(css,/\.admin-side nav\{overflow:hidden!important\}/);
  assert.match(css,/\.admin-main\{margin-left:268px\}/);
});

test('tab runtime preserves existing admin modules while switching visible groups',()=>{
  for(const id of ['controlTower','merchantManager','memberReview','noticeManager','resourceManager','siteModeManager','languageManager','petitionManager'])assert.match(js,new RegExp(id));
  assert.match(js,/classList\.toggle\('admin-tab-hidden'/);
  assert.match(js,/routeTo\(id\)/);
  assert.match(js,/key!==id/);
  assert.match(js,/url\.searchParams\.delete\('section'\)/);
  assert.match(html,/href="\.\.\/programs\/ai-marketing-2026\/manage\/"/);
});

test('empty review queue collapses without hiding non-empty work',()=>{
  assert.match(js,/classList\.toggle\('is-empty',Number\.parseInt\(due\.textContent/);
  assert.match(css,/\.tower-review-due\.is-empty \.tower-review-due-list\{display:none\}/);
});

test('notice operations are handed to the authenticated public user surface',async()=>{
  const [home,board,adminNotices,redirects]=await Promise.all([
    fs.readFile(new URL('./index.html',import.meta.url),'utf8'),
    fs.readFile(new URL('./notice-board-v2.js',import.meta.url),'utf8'),
    fs.readFile(new URL('./admin-notices.js',import.meta.url),'utf8'),
    fs.readFile(new URL('./_redirects',import.meta.url),'utf8')
  ]);
  assert.match(home,/notice-board-v2\.js/);
  assert.match(home,/name="id"/);
  for(const marker of ['data-board-edit','data-board-delete',"method:id?'PUT':'POST'",'/api/admin-session'])assert.ok(board.includes(marker),marker);
  assert.match(board,/toggle\.hidden=!canManage/);
  assert.match(adminNotices,/실제 사용자 화면/);
  assert.doesNotMatch(adminNotices,/method:'PUT'|method:'POST'|method:'DELETE'/);
  assert.match(redirects,/\/notices\/\*\s+\/index\.html\s+200/);
});


test('notice permalink shell preserves canonical asset and link base',async()=>{
  const home=await fs.readFile(new URL('./index.html',import.meta.url),'utf8');
  assert.match(home,/location\.hostname==='ekodi\.kr'\?'\/cgma\/':'\/'/);
  assert.doesNotMatch(home,/<\/script>\\n\s*<script src="notice-board-v2\.js/);
});


test('CGMA uses EKODI native browser verification after production deploy',async()=>{
  const workflow=await fs.readFile(new URL('./.github/workflows/cloudflare-pages-deploy.yml',import.meta.url),'utf8');
  assert.match(workflow,/native_surface_verification_desktop:/);
  assert.match(workflow,/native_surface_verification_mobile:/);
  assert.equal((workflow.match(/ekodi-background-browser-worker\.yml@main/g)||[]).length,2);
  assert.equal((workflow.match(/surface_paths:\s*\/cgma\/,\/cgma\/notices\/1/g)||[]).length,2);
  assert.match(workflow,/device_profile:\s*desktop/);
  assert.match(workflow,/device_profile:\s*mobile-portrait/);
  assert.equal((workflow.match(/needs\.deploy\.outputs\.deployed == 'true'/g)||[]).length,2);
  assert.doesNotMatch(workflow,/tinyfish|browserless|browserbase|selenium-grid/i);
});
