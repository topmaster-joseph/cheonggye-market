import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const sql=read('./migrations/supabase/20261130_cgma_assembly_2026_proposal.sql'),js=read('./programs/assembly/2026/assembly.js'),conf=read('./migrations/supabase/20261130b_cgma_assembly_2026_confirmed.sql'),html=read('./programs/assembly/2026/index.html');
test('canonical page and shared auth',()=>{assert.match(html,/제3회 청계면상인회 정기총회/);assert.match(html,/cgma-programs.js/);assert.match(js,/P\.loginUrl\(/);assert.doesNotMatch(js,/X-Demo-Identity|localStorage|service_role/);execFileSync(process.execPath,['--check',new URL('./programs/assembly/2026/assembly.js',import.meta.url).pathname]);});
test('SQL proposal closes direct access and write to anon',()=>{assert.match(sql,/enable row level security/);assert.match(sql,/revoke all on public.cgma_assembly_2026 from public, anon, authenticated/);assert.match(sql,/grant execute on function public.cgma_assembly_2026_write\(text,jsonb\) to authenticated/);assert.match(sql,/current_site_workspaces\('cgma'\)/);assert.match(sql,/for update/);assert.match(sql,/separate_approval_required/);assert.match(sql,/attendance_locked/);assert.match(sql,/where o->>'author'=c->>'person'/);});

test('SQL function bodies have paired dollar quotes',()=>{assert.equal((sql.match(/\$\$/g)||[]).length,6);assert.doesNotMatch(sql,/as \$\s*\n/);assert.equal((sql.match(/as \$\$/g)||[]).length,3);});

test('assembly link uses approved snapshot or officer only',()=>{const entry=read('./cgma-assembly-entry.js');assert.match(entry,/!result\.published&&result\.role!=='officer'/);assert.match(entry,/P\.route\('\/programs\/assembly\/2026\/'\)/);assert.doesNotMatch(entry,/innerHTML|\.draft/);assert.match(read('./index.html'),/cgma-assembly-entry\.js/);assert.match(read('./programs/index.html'),/cgma-assembly-entry\.js/);});
test('gateway distinguishes assembly document from accidental homepage fallback',async()=>{const source=read('./cgma-root-gateway.js');const {default:gateway}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));const prev=globalThis.fetch;try{const req=new Request('https://ekodi.kr/cgma/programs/assembly/2026/');globalThis.fetch=async()=>new Response('<html><head></head><body>homepage</body></html>',{headers:{'content-type':'text/html'}});const bad=await gateway.fetch(req,{});assert.equal(bad.status,503);assert.equal(bad.headers.get('X-EKODI-CGMA-Assembly'),'unavailable');assert.doesNotMatch(await bad.text(),/homepage/);globalThis.fetch=async()=>new Response(html,{headers:{'content-type':'text/html'}});const good=await gateway.fetch(req,{});assert.equal(good.status,200);assert.equal(good.headers.get('X-EKODI-CGMA-Assembly'),'2026');assert.equal(good.headers.get('Cache-Control'),'no-store');assert.match(await good.text(),/data-cgma-assembly="2026"/);}finally{globalThis.fetch=prev;}});



test('confirmed plan: 2026-12-17 15:00-16:00, survey retired',()=>{assert.match(conf,/'date','2026-12-17','start','15:00','end','16:00'/);assert.match(conf,/raise exception 'date_confirmed'/);assert.match(conf,/p_action in \('survey_vote','survey_set'\) then raise exception 'survey_closed'/);assert.doesNotMatch(js,/개최일 설문|survey_vote|survey_set|의견수렴중/);assert.match(js,/2026년 12월 17일\(목\)/);assert.doesNotMatch(js,/2026-12-16/);});
test('four public tabs plus officer-only management, no meeting documents',()=>{assert.match(js,/'기본계획':basicPlan,'회의안건':agendaTab,'경과보고':progressTab,'총회예산안':budgetTab,'참여신청':signup/);assert.match(js,/officer\(\)\?\{'참석관리':attendance,'공개관리':publishTab\}/);assert.doesNotMatch(js,/회의자료|회의록|준비관리|document_save/);});
test('itemised budget totals 700,000 with server-side amounts',()=>{const seed=JSON.parse(conf.match(/draft=draft\|\|'(\{[\s\S]+?\})'::jsonb/)[1]);assert.equal(seed.budgetLines.length,5);assert.equal(seed.budgetLines.reduce((n,l)=>{assert.equal(l.qty*l.unit,l.amount);return n+l.amount},0),700000);assert.equal(seed.budgetTotal,700000);assert.equal(seed.agenda.length,7);assert.match(conf,/'amount',qty\*unit/);assert.match(js,/<table class="budget">/);});
test('publication is the chair (super admin) alone and never seeded as published',()=>{assert.match(conf,/is_chair:=coalesce\(private.is_platform_admin\(\),false\)/);assert.match(conf,/if not is_chair then raise exception 'chair_required'/);assert.doesNotMatch(conf,/separate_approval_required/);assert.match(conf,/where id=1 and published is null;/);assert.doesNotMatch(conf,/set[^;]*published\s*=\s*'/);assert.doesNotMatch(js,/payment|purchase|issueVoucher/);});

test('gift is a 50L waste-bag bundle and the past-year progress report is listed',()=>{const c=read('./migrations/supabase/20261130c_cgma_assembly_2026_progress_gift.sql');const d=JSON.parse(c.match(/draft=draft\|\|'(\{[\s\S]+?\})'::jsonb/)[1]);
 assert.equal(d.gift,'쓰레기봉투 50L 1묶음');assert.equal(d.budgetLines.reduce((n,l)=>{assert.equal(l.qty*l.unit,l.amount);return n+l.amount},0),d.budgetTotal);assert.equal(d.budgetTotal,595000);
 assert.equal(d.agenda[2].title,'지난 1년간 경과보고');assert.ok(d.progress.length>=5);assert.ok(d.progress.some(x=>/확인필요/.test(x.detail)));
 assert.match(c,/if coalesce\(p->>'gift',''\) <> '쓰레기봉투 50L 1묶음' then raise exception 'invalid_gift'/);assert.match(c,/'progress',s.draft->'progress'/);assert.doesNotMatch(c,/'10000'::jsonb|giftAmount/);
 assert.doesNotMatch(js,/상품권|청계패스|온누리/);assert.match(js,/const GIFT='쓰레기봉투 50L 1묶음'/);assert.match(js,/<ol class="progress">/);});

test('new participation contract is server-gated and old link is compatible',()=>{
 assert.match(js,/rosterParticipationVersion===1/);
 assert.match(js,/value==='참가신청'\?signupTab:value==='예산안'\?'총회예산안':value/);
 assert.match(js,/P\.loginUrl\(\{selectProvider:true\}\)/);
 assert.match(js,/정회원 확인 완료 · 등록정보를 자동으로 입력했습니다/);
 assert.match(js,/if\(!rosterEnabled\(\)&&!rosterPaused\(\)\)save\('rsvp'/);
 assert.match(js,/rosterEnabled\(\)&&roster\?\.status==='confirmed'\)save\('rsvp_verified'/);
 assert.match(js,/1인 1상가/);
 assert.match(js,/총회 당일 정회원 가입 완료 후/);
 assert.doesNotMatch(js,/localStorage|sessionStorage/);
});

test('a paused security cutover does not offer legacy registration',()=>{assert.match(js,/rosterParticipationPaused===true/);assert.match(js,/rosterPaused\(\)\?'<p class="notice">정회원 확인 서비스가 일시 중지/);assert.match(js,/if\(!rosterEnabled\(\)&&!rosterPaused\(\)\)save\('rsvp'/);});

test('materials use separate authenticated snapshot and never legacy public plan',()=>{assert.match(js,/materials\.publishedRevision===s\.published\?\.revision/);assert.match(js,/function progressTab\(\)\{const d=materialsPlan\(\)/);assert.match(js,/function budgetTab\(\)\{const d=materialsPlan\(\)/);assert.match(js,/cgma_assembly_materials_publish/);assert.match(js,/s\.materialsDue!==true/);});

test('detailed agenda never renders the legacy public snapshot',()=>{assert.match(js,/function agendaTab\(\)\{const d=agendaPlan\(\)/);assert.match(js,/materials\.publishedRevision===s\.published\?\.revision/);});

test('overview and grouped navigation preserve approved notice only',()=>{assert.match(html,/class="assembly-overview"/);assert.match(html,/id="overview"/);assert.match(js,/function renderOverview\(\)\{\s*const el=\$\('overview'\);const d=s\.published;/);assert.match(js,/group\('총회 안내',general\);if\(management\.length\)group\('임원 관리',management\)/);assert.match(js,/\$\('content'\)\.innerHTML=sections\[active\]\(\)/);assert.match(js,/aria-controls','content'/);});

test('ordinary member intake shares the new application record and remains pending',()=>{
 const member=read('./member.js'),page=read('./member/index.html'),sql=read('./migrations/supabase/20261201zz_cgma_special_participation_requests.sql');
 assert.match(member,/sharedJoinCall\('submit'/);
 assert.match(member,/sharedJoinCall\('read'/);
 assert.match(page,/가입비 50,000원/);assert.match(page,/2027년도 연회비 60,000원/);
 assert.match(sql,/create or replace function public\.cgma_new_member_application/);
 assert.match(sql,/requested_store_name,assembly_requested/);
 assert.match(js,/q\.assemblyRequested!==false/);
 assert.match(js,/cgma_new_member_resolve_store/);
});

test('new applicant screen requires active account, both receipts and matching fresh roster link',()=>{
 const member=read('./member.js');
 assert.match(member,/const newApplicant=sharedJoin\.enabled&&sharedJoin\.kind==='same_day_member'/);
 assert.match(member,/access\.status==='active'&&\['pending','completed'\]\.includes\(sharedJoin\.status\)&&sharedJoin\.joiningFeeConfirmed===true&&sharedJoin\.annualFeeConfirmed===true/);
 assert.match(member,/proof\?\.status==='confirmed'&&proof\.profile\?\.storeId===sharedJoin\.storeId/);
 assert.match(member,/if\(confirmed\)\{await authorizedUI\(\);return;\}/);
 assert.match(member,/정회원 명부 및 관리자 승인 확인 대기/);
});

test('independent account approval is required in new member presentation',()=>{
 const member=read('./member.js'),sql=read('./migrations/supabase/20261202_cgma_new_member_account_approval.sql');
 assert.match(member,/sharedJoin\.accountApproved===true/);
 assert.match(sql,/cgma_new_member_account_approvals/);
 assert.match(sql,/cgma_review_api_required/);
 assert.match(sql,/membership_approval_required/);
});
