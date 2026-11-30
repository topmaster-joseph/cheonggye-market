// CGMA-PROGRAMS-001 contract: one '행사·참여' menu, registry-driven hub, user-page management that is
// fail-closed, no privileged keys in the browser, and the AI 교육 신청 page wired to the single source.
import test from 'node:test';
import './cgma-assembly-2026-contract.test.mjs';
import './tests/cgma-program-presentation.test.cjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('./'+p,import.meta.url),'utf8');
const home=read('index.html'),js=read('cgma-programs.js'),hub=read('programs/index.html');
const edu=read('programs/ai-marketing-2026/index.html'),eduJs=read('programs/ai-marketing-2026/app.js');
const manageHtml=read('programs/ai-marketing-2026/manage/index.html'),manageJs=read('programs/ai-marketing-2026/manage/app.js');
const admin=read('admin/index.html'),inline=read('cgma-inline-management.js'),sql=read('migrations/supabase/20261022_cgma_programs_registry.sql');

test('top menu carries one stable 행사·참여 entry instead of one link per event',()=>{
  const nav=home.match(/<nav id="nav"[\s\S]*?<\/nav>/)[0];
  assert.match(nav,/<a href="#cgmaProgramsStrip" class="nav-programs" data-home-section="events">행사·참여<\/a>/);
  assert.doesNotMatch(nav,/festival\/2026\/apply\/|festival\/2026\/coupon\/|ai-education\//);
});

test('home strip is registry-driven with fail-closed unavailable state; festival notice self-expires',()=>{
  assert.match(home,/id="cgmaProgramsStrip" data-home-only/);
  assert.match(home,/data-programs-grid>\s*<p class="cgp-empty">행사 목록을 확인 중입니다/);
  assert.doesNotMatch(home.match(/id="cgmaProgramsStrip"[\s\S]*?<\/section>/)[0],/모집 중|참여 신청|참가 신청/);
  assert.match(js,/p.phase!==\x27past\x27/);
  assert.match(home,/class="cgma-festival-alert" data-home-only data-expires="2026-10-28"/);
  assert.match(js,/function expireStatic\(\)/);
  assert.match(js,/행사 목록을 불러오지 못했습니다/);
  assert.match(js,/el.dataset.state===\x27error\x27/);
  assert.ok(home.indexOf('site-path.js')<home.indexOf('cgma-programs.js'),'route helper loads first');
});

test('browser code holds only the publishable key and never a service credential',()=>{
  for(const src of [js,eduJs,manageJs]){
    assert.doesNotMatch(src,/service_role|SUPABASE_SERVICE|secret/i);
  }
  assert.match(js,/sb_publishable_/);
  assert.doesNotMatch(eduJs,/p_pin:\s*['"][^'"]+['"]/,'no PIN in page code');
});

test('private roster stays isolated and requires a positive server admin decision',()=>{
  assert.match(js,/rpc\('cgma_is_site_admin',\{\},\{auth:true\}\)\.then\(v=>v===true\)\.catch\(\(\)=>false\)/);
  assert.match(manageJs,/admin=await P\.isAdmin\(\);/);
  assert.match(manageJs,/if\(admin\)\{[\s\S]*?panelShell\(\);[\s\S]*?panel\.hidden=false;/);
  assert.match(manageJs,/else\{[\s\S]*?관리자 인증이 필요합니다/);
  assert.doesNotMatch(eduJs,/cgma_ai_edu_2026_admin_list|cgma_ai_edu_2026_admin_update|panelShell/);
  assert.doesNotMatch(edu,/id="manage" class="manage"/);
});

test('rendered registry text is escaped and links are limited to site paths or https',()=>{
  assert.match(js,/const esc=v=>String\(v\?\?''\)\.replace\(\/\[&<>"'\]\/g/);
  assert.match(js,/function safeHref\(v\)\{[\s\S]*?\^https:[\s\S]*?startsWith\('\/'\)[\s\S]*?return '';/);
  assert.match(sql,/apply_url ~ '\^\(\/\[\^\\s<>"\]\*\|https:\/\/\[\^\\s<>"\]\+\)\$'/);
});

test('hub groups now / soon / past as accessible tabs without stale enrollment links',()=>{
  for(const g of ['now','soon','past'])assert.match(hub,new RegExp(`data-group="${g}"`));
  assert.match(hub,/data-programs-error hidden/);
  assert.match(hub,/role="tablist"/);
  assert.match(hub,/id="panel-past" role="tabpanel"[^>]*hidden/);
  assert.doesNotMatch(hub,/간편 신청 \(11월 10일 마감\)|참여부스 신청/);
  assert.match(js,/selectPhase\(/);
  assert.match(js,/ArrowRight/);
  assert.match(hub,/data-admin-bar hidden/);
});

test('AI 교육 public intake retains public RPCs while management is a separate noindex page',()=>{
  for(const fn of ['cgma_ai_edu_2026_public_stats','cgma_ai_edu_2026_apply','cgma_ai_edu_2026_lookup'])assert.ok(eduJs.includes(fn),fn);
  for(const fn of ['cgma_ai_edu_2026_admin_list','cgma_ai_edu_2026_admin_update'])assert.ok(manageJs.includes(fn),fn);
  assert.match(edu,/href="\.\/manage\/">신청현황 관리/);
  assert.match(edu,/id="f-privacy" name="consent_privacy" required/);
  assert.match(edu,/개인정보 수집·이용 안내 보기/);
  assert.match(manageHtml,/name="robots" content="noindex,nofollow,noarchive"/);
  assert.match(manageHtml,/id="manage" class="manage" aria-label/);
  assert.match(manageHtml,/id="cgma-roster-login"[\s\S]*?Google 계정으로 로그인/);
  assert.match(manageHtml,/href="\.\.\/">참가 신청 페이지로 돌아가기/);
  assert.match(eduJs,/P\.whenAuthReady\(\)\.finally\(\(\)=>location\.replace\(P\.route/);
});

test('admin console links to user-page management instead of duplicating it; member review is inline',()=>{
  assert.match(admin,/href="\.\.\/programs\/#manage">행사·활동 등록·관리 ↗/);
  assert.match(admin,/href="\.\.\/programs\/ai-marketing-2026\/manage\/">AI 교육 신청현황 ↗/);
  assert.match(inline,/member:\[\['memberReview',null,'정회원 신청 승인'\]\]/);
});

test('migration is additive, RLS-closed, definer functions pin search_path and audit writes',()=>{
  const code=sql.replace(/^\s*--.*$/gm,'');
  assert.doesNotMatch(code,/\bdrop\s+table\b|\btruncate\b|\bdelete\s+from\s+public\.cgma_(?!ai_edu_2026_admin_attempts)/i);
  assert.match(sql,/alter table public\.cgma_programs enable row level security;/);
  assert.match(sql,/revoke all on public\.cgma_programs from anon, authenticated;/);
  const definers=sql.match(/security definer set search_path = ''/g)||[];
  assert.ok(definers.length>=6,'every definer function pins an empty search_path');
  assert.match(sql,/insert into public\.cgma_admin_audit/);
  assert.match(sql,/has_tenant_admin_access\('c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid\)/);
});

test('homepage event submenu has three accessible state tabs and preserves registry truth',()=>{for(const key of ['now','soon','past'])assert.match(home,new RegExp('data-home-event-phase="'+key+'"'));assert.match(js,/tabs\.hidden=!inEvents\(\)/);assert.match(js,/inEvents\(\)\?pick\(phase\):list\.filter/);});
