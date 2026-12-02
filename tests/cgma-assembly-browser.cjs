// Isolated UI test: local static source and synthetic read-only role fixtures. Never calls production.
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {resolve,sep}=require('node:path');
const assert=require('node:assert/strict');
const root=process.cwd();
const conf=readFileSync(resolve(root,'migrations/supabase/20261130b_cgma_assembly_2026_confirmed.sql'),'utf8');
const draft=JSON.parse(conf.match(/draft=draft\|\|'(\{[\s\S]+?\})'::jsonb/)[1]);
const conf2=readFileSync(resolve(root,'migrations/supabase/20261130c_cgma_assembly_2026_progress_gift.sql'),'utf8');
Object.assign(draft,JSON.parse(conf2.match(/draft=draft\|\|'(\{[\s\S]+?\})'::jsonb/)[1]));
const published={...draft,approvedBy:'chair',revision:3};
const fixtures={
 chair:{role:'officer',chair:true,revision:10,draft,published,attendance:{'00000000-0000-4000-8000-000000000009':{choice:'참석',role:'guest',approved:false,present:false,paid:false,revision:3},'00000000-0000-4000-8000-000000000008':{choice:'참석',role:'member',approved:true,present:true,paid:false,revision:3}},ownAttendance:null},
 officer:{role:'officer',chair:false,revision:10,draft,published:null,attendance:{},ownAttendance:null},
 member:{role:'member',published,attendance:{choice:'참석',approved:true,revision:3}},
 anonymous:{role:'anonymous',published:null}
};
function fixtureBootstrap(data,role,roster){window.__rosterFixtureCalls=[];window.__reviewFixtureCalls=[];window.CGMA_PROGRAMS={esc:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),whenAuthReady:async()=>{},currentUser:async()=>role==='anonymous'?null:{id:'fixture'},rpc:async(fn,args)=>{if(fn==='cgma_assembly_2026_read')return data;if(data.fixtureNewApplicants&&fn==='cgma_assembly_2026_special_queue')return data.fixtureNewApplicants;if(data.fixtureNewApplicants&&fn==='cgma_assembly_2026_confirm_new_member_fees'){const q=data.fixtureNewApplicants.find(x=>x.personId===args.p_person&&x.version===args.p_version);if(!q)throw Error('stale');q.joiningFeeConfirmed=q.joiningFeeConfirmed||args.p_joining;q.annualFeeConfirmed=q.annualFeeConfirmed||args.p_annual;q.version++;return {status:'pending'};}if(data.fixtureSpecial&&fn==='cgma_assembly_2026_special_request'){const a=args.p_action;if(a==='stores')return [{id:'fixture-shop',name:'시험 상가'}];if(a==='read')return window.__specialRequest||{status:'none'};if(a==='submit'){window.__specialRequest={...args.p,status:'pending',version:1};return {status:'pending'};}if(a==='attendance_intent'){window.__specialRequest={...window.__specialRequest,assemblyRequested:args.p.attend,version:window.__specialRequest.version+1};return {status:window.__specialRequest.status,assemblyRequested:args.p.attend};}if(a==='withdraw'){window.__specialRequest={...window.__specialRequest,status:'withdrawn',version:2};return {status:'withdrawn'};}}throw Error('writes disabled in fixture');},route:v=>v,loginUrl:()=>'/test-login',rosterSelf:async input=>{window.__rosterFixtureCalls.push(input===undefined?'read':'claim');return input===undefined?roster:{status:'review_pending'};},assemblyMaterials:async()=>data.fixtureMaterials||{status:'withheld'},rosterReviewAuthority:async()=>data.fixtureReviewer===true,rosterReview:async input=>{window.__reviewFixtureCalls.push(input||'queue');if(input)return {status:'confirmed'};return {status:'review_queue',items:window.__reviewFixtureCalls.some(x=>x!=='queue')?[]:data.fixtureReviewItems||[]};}};}
const server=createServer((req,res)=>{
 try{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(p.endsWith('/'))p+='index.html';
 const file=resolve(root,'.'+p);
 if(!file.startsWith(root+sep))throw Error('outside root');
 const types={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8'};
 res.writeHead(200,{'content-type':types[file.split('.').pop()]||'application/octet-stream'});res.end(readFileSync(file));}
 catch{res.writeHead(404);res.end('not found');}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of [320,360,390,768,1280]){
  for(const role of ['chair','officer','member','anonymous']){
   const page=await browser.newPage({viewport:{width,height:800}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin)return route.abort();
    if(u.pathname==='/cgma-programs.js'){
     const stub='('+fixtureBootstrap.toString()+')('+JSON.stringify(fixtures[role])+','+JSON.stringify(role)+');';
     return route.fulfill({contentType:'application/javascript',body:stub});
    }
    return route.continue();
   });
   await page.goto(origin+'/programs/assembly/2026/');
   await page.locator('#tabs button').first().waitFor();
   const fit=async label=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' '+role+' '+label+' horizontal overflow');
   await fit('initial');
   const tabs=await page.locator('#tabs button').allTextContents();
   const expected=['기본계획','회의안건','경과보고','총회예산안','참여신청',...(role==='chair'||role==='officer'?['참석관리','공개관리']:[])];
   assert.deepEqual(tabs,expected,width+' '+role+' tabs');
   // Overview is always present, and management navigation is visibly separated.
   assert.equal(await page.locator('.assembly-overview').count(),1);
   assert.equal(await page.locator('#tabs .tab-group').count(),role==='chair'||role==='officer'?2:1);
   assert.equal(await page.locator('#tabs button[aria-pressed=true]').count(),1);
   assert.equal(await page.locator('#content').getAttribute('aria-label'),'기본계획');
   assert.equal(await page.locator('#content ol.agenda,#content ol.progress,#content table.budget,#content #rsvp').count(),0);
   assert.equal(await page.locator('#overview table,#overview ol,#overview form').count(),0);
   assert.equal(await page.locator('#overview').getByText('595,000원').count(),0);

   assert.equal(await page.getByText('개최일 설문').count(),0);assert.equal(await page.getByText('회의자료').count(),0);
   const open=async name=>{await page.getByRole('button',{name,exact:true}).click();await fit(name);assert.equal(await page.locator('#content').getAttribute('aria-label'),name);assert.equal(await page.locator('#tabs button[aria-pressed=true]').count(),1);assert.equal(await page.locator('.assembly-overview').count(),1);if(name!=='회의안건')assert.equal(await page.locator('#content ol.agenda').count(),0);if(name!=='경과보고')assert.equal(await page.locator('#content ol.progress').count(),0);if(name!=='총회예산안')assert.equal(await page.locator('#content table.budget').count(),0);};
   if(role==='anonymous'){
    assert.ok(await page.getByText('회장 승인 후 공개합니다').first().isVisible());
    assert.equal(await page.getByText('비비큐 무안청계점').count(),0);
    await open('총회예산안');assert.equal(await page.locator('table.budget').count(),0);
   }else{
    assert.ok(await page.getByText('2026년 12월 17일(목) 오후 3시~4시').isVisible());
    await open('회의안건');if(role==='member'){await page.getByText('정회원 확인 또는 자료 공개 상태를 확인해 주세요.').waitFor();assert.equal(await page.locator('ol.agenda > li').count(),0);}else{assert.equal(await page.locator('ol.agenda > li').count(),7);assert.ok(await page.getByText('지난 1년간 경과보고').first().isVisible());}
    await open('경과보고');
    if(role==='member'){
     assert.equal(await page.locator('ol.progress > li').count(),0);
     assert.ok(await page.getByText('12월 17일 오후 3시 이후 회장 별도 승인으로 공개합니다.',{exact:false}).isVisible());
     await open('총회예산안');assert.equal(await page.locator('table.budget').count(),0);
     assert.equal(await page.getByText('595,000원').count(),0);
    }else{
     assert.equal(await page.locator('ol.progress > li').count(),8);assert.equal(await page.locator('ol.progress > li.todo').count(),1);assert.equal(await page.getByText('상품권').count(),0);
     await open('총회예산안');assert.equal(await page.locator('table.budget tbody tr').count(),5);
     assert.ok(await page.locator('table.budget tfoot').getByText('595,000원').isVisible());
     assert.ok(await page.getByText('수량').count()>0);
    }
    await open('참여신청');
    if(role==='member'){assert.ok(await page.getByText('참석 신청 완료').isVisible());assert.equal(await page.locator('input[type=radio][name=choice]').count(),2);}
    if(role==='officer'){assert.ok(await page.getByText('회장 승인 후 공개합니다').isVisible());}
    if(role==='chair'||role==='officer'){
     await open('기본계획');await page.locator('details.edit summary').click();assert.equal(await page.locator('input[name=venue]').inputValue(),'비비큐 무안청계점');assert.equal(await page.locator('input[name=date],select[name=date]').count(),0);await fit('plan edit');
     await open('총회예산안');await page.locator('details.edit summary').click();assert.match(await page.locator('textarea[name=lines]').inputValue(),/참석 기념품 \| .+ \| 50 \| 7900/);
     await open('공개관리');
     assert.equal(await page.locator('#publish').count(),role==='chair'?1:0,role+' publish button');
     if(role==='officer')assert.ok(await page.getByText('회장 계정으로 로그인하면').isVisible());
    }
    if(role==='chair'){await open('참석관리');assert.equal(await page.locator('[data-action=approve_guest]').count(),1);assert.equal(await page.locator('[data-action=gift_record]').count(),1);}
   }
   assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,role);
  }
 }
 // Exercise the actual gated signup UI with synthetic member responses only.
 for(const width of [320,1280]){
  for(const roster of [{status:'confirmed',profile:{storeId:'fixture-store',store:'시험 상가',name:'시험 회원',phone:'01000000000'}},{status:'verification_required'},{status:'review_pending'},{status:'unavailable'}]){
   const page=await browser.newPage({viewport:{width,height:800}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
    if(u.pathname==='/cgma-programs.js'){
     const data={role:'member',published,attendance:null,rosterParticipationVersion:1};
     const stub='('+fixtureBootstrap.toString()+')('+JSON.stringify(data)+',"member",'+JSON.stringify(roster)+');';
     return route.fulfill({contentType:'application/javascript',body:stub});
    }
    return route.continue();
   });
   // The preexisting shared URL must still open the newly named tab.
   await page.goto(origin+'/programs/assembly/2026/?tab='+encodeURIComponent('참가신청'));
   await page.getByRole('heading',{name:'참여신청',exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'참여신청',exact:true}).first().getAttribute('aria-pressed'),'true');
   await page.waitForFunction(()=>window.__rosterFixtureCalls?.length===1);
   assert.equal(await page.locator('#rsvp').count(),0);
   if(roster.status==='confirmed'){
    await page.locator('#verifiedRsvp').waitFor();
    assert.equal(await page.locator('#verifiedRsvp input[name=store]').inputValue(),'시험 상가');
    assert.equal(await page.locator('#verifiedRsvp input[name=name]').inputValue(),'시험 회원');
    assert.equal(await page.locator('#verifiedRsvp input[name=phone]').inputValue(),'01000000000');
    assert.ok(await page.locator('#verifiedRsvp input[name=store]').getAttribute('readonly')!==null);
   }else if(roster.status==='verification_required'){
    await page.locator('#rosterClaim').waitFor();
    assert.equal(await page.locator('#rosterClaim input[name=name]').inputValue(),'');
    await page.locator('#rosterClaim input[name=store]').fill('시험 상가');
    await page.locator('#rosterClaim input[name=name]').fill('시험 회원');
    await page.locator('#rosterClaim input[name=phone]').fill('01000000000');
    await page.locator('#rosterClaim input[name=consent]').check();
    await page.locator('#rosterClaim button').click();
    await page.getByText('정회원 연결 확인 대기 중입니다.',{exact:false}).waitFor();
    assert.equal(await page.locator('#verifiedRsvp').count(),0);
   }else{
    await page.locator('#rosterRefresh').waitFor();
    assert.equal(await page.locator('#verifiedRsvp').count(),0);
    assert.equal(await page.locator('#rosterClaim').count(),0);
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' '+roster.status+' overflow');
   assert.deepEqual(errors,[]);await page.close();console.log('ROSTER_UI_PASS',width,roster.status);
  }
 }
 // Reviewer approval UI: synthetic account-bound authority and masked contact only.
 for(const width of [320,1280]){
  for(const allowed of [false,true]){
   const page=await browser.newPage({viewport:{width,height:800}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
    if(u.pathname==='/cgma-programs.js'){
     const data={role:'member',published,attendance:null,rosterParticipationVersion:1,fixtureReviewer:allowed,fixtureReviewItems:[{status:'candidate',personId:'fixture-person',version:'v1',rosterNo:'1',storeId:'fixture-shop',store:'시험 상가',name:'시험 회원',phoneMasked:'010****1234'}]};
     const stub='('+fixtureBootstrap.toString()+')('+JSON.stringify(data)+',"member",'+JSON.stringify({status:'verification_required'})+');';
     return route.fulfill({contentType:'application/javascript',body:stub});
    }
    return route.continue();
   });
   await page.goto(origin+'/programs/assembly/2026/');
   await page.locator('#tabs button').first().waitFor();
   const tab=page.getByRole('button',{name:'정회원 확인 관리',exact:true});
   assert.equal(await tab.count(),allowed?1:0);
   if(allowed){
    await tab.click();await page.locator('[data-roster-review]').waitFor({state:'attached'});
    assert.ok(await page.getByText('010****1234',{exact:true}).isVisible());
    await page.locator('#content details.row summary').click();
    const form=page.locator('[data-roster-review]');
    await form.locator('select').selectOption('registered_contact');await form.locator('input[name=attest]').check();
    await form.getByRole('button',{name:'정회원 연결 승인'}).click();
    await page.getByText('확인 대기 중인 요청이 없습니다.',{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.__reviewFixtureCalls.filter(x=>x!=='queue')),[{personId:'fixture-person',storeId:'fixture-shop',version:'v1',reviewMethod:'registered_contact'}]);
   }else{assert.deepEqual(await page.evaluate(()=>window.__reviewFixtureCalls),[]);}
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' reviewer overflow');
   assert.deepEqual(errors,[]);await page.close();console.log('ROSTER_REVIEW_UI_PASS',width,allowed);
  }
 }
 // Special request submissions are isolated fixtures, not actual attendance writes.
 for(const width of [320,1280]){
  for(const kind of ['proxy','same_day_member']){
   const page=await browser.newPage({viewport:{width,height:800}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
    if(u.pathname==='/cgma-programs.js'){
     const data={role:'member',published,attendance:null,rosterParticipationVersion:1,fixtureSpecial:true};
     return route.fulfill({contentType:'application/javascript',body:'('+fixtureBootstrap.toString()+')('+JSON.stringify(data)+',"member",{status:"verification_required"});'});
    }
    return route.continue();
   });
   await page.goto(origin+'/programs/assembly/2026/?tab='+encodeURIComponent('참여신청'));
   await page.locator('#rosterClaim').waitFor();
   await page.locator('#specialOpen').click();
   const form=page.locator('#specialForm');await form.waitFor();
   await form.locator('select[name=kind]').selectOption(kind);
   await form.locator('select[name=storeId]').selectOption('fixture-shop');
   await form.locator('input[name=name]').fill('시험 참여자');
   await form.locator('input[name=phone]').fill('010-0000-1234');
   await form.locator('input[name=consent]').check();
   await form.getByRole('button',{name:'확인 요청 접수'}).click();
   await page.locator(kind==='proxy'?'#specialWithdraw':'#specialAttendanceIntent').waitFor();
   assert.equal(await page.evaluate(()=>window.__specialRequest.status),'pending');
   assert.equal(await page.evaluate(()=>window.__specialRequest.kind),kind);
   assert.equal(await page.locator('#verifiedRsvp').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(kind==='proxy'){
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#specialWithdraw').click();
    await page.locator('#specialWithdraw').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>window.__specialRequest.status),'withdrawn');
   }else{
    await page.locator('#specialAttendanceIntent').click();
    await page.getByRole('button',{name:'총회 참석 의사 등록',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.__specialRequest.status),'pending');
    assert.equal(await page.evaluate(()=>window.__specialRequest.assemblyRequested),false);
    await page.locator('#specialAttendanceIntent').click();
    await page.getByRole('button',{name:'총회 참석 의사 취소',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.__specialRequest.assemblyRequested),true);
    assert.equal(await page.evaluate(()=>window.__specialRequest.status),'pending');
   }
   assert.deepEqual(errors,[]);await page.close();console.log('SPECIAL_REQUEST_UI_PASS',width,kind);
  }
 }
 // Manual receipt review, using only synthetic data and local RPC stubs.
 for(const width of [320,1280]){
  const page=await browser.newPage({viewport:{width,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
   if(u.pathname==='/cgma-programs.js'){
    const data={...fixtures.chair,rosterParticipationVersion:1,fixtureReviewer:true,fixtureNewApplicants:[{personId:'fixture-new',version:1,kind:'same_day_member',store:'시험 상가',name:'시험 회원',phoneMasked:'010****1234',status:'pending',joiningFeeConfirmed:false,annualFeeConfirmed:false}]};
    return route.fulfill({contentType:'application/javascript',body:'('+fixtureBootstrap.toString()+')('+JSON.stringify(data)+',"chair");'});
   }
   return route.continue();
  });
  await page.goto(origin+'/programs/assembly/2026/?tab='+encodeURIComponent('참석관리'));
  const form=page.locator('[data-receipt-index]');await form.waitFor();
  assert.ok(await page.getByText('비고: 신규신청자 · 가입비 미확인 · 연회비 미확인',{exact:false}).isVisible());
  await form.locator('input[name=joining]').check();page.once('dialog',d=>d.accept());await form.getByRole('button').click();
  await page.getByText('비고: 신규신청자 · 가입비 확인 · 연회비 미확인',{exact:false}).waitFor();
  assert.equal(await form.locator('input[name=joining]').isDisabled(),true);
  await form.locator('input[name=annual]').check();page.once('dialog',d=>d.accept());await form.getByRole('button').click();
  await page.getByText('납부 확인 완료 · 별도 정회원 승인 대기',{exact:true}).waitFor();
  assert.equal(await page.locator('[data-receipt-index]').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
  await page.close();console.log('NEW_MEMBER_RECEIPT_UI_PASS',width);
 }
 // Materials remain separate from even a mistakenly full legacy public payload.
 for(const width of [320,1280]){
  for(const state of ['released','verification_required','stale']){
   const page=await browser.newPage({viewport:{width,height:800}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
    if(u.pathname==='/cgma-programs.js'){
     const data={role:'member',published,attendance:null,materialsAvailable:true,materialsReleaseVersion:2,fixtureMaterials:state==='verification_required'?{status:state}:{status:'released',publishedRevision:state==='stale'?2:3,agenda:draft.agenda,materials:{progress:draft.progress,budgetLines:draft.budgetLines,budgetTotal:draft.budgetTotal}}};
     return route.fulfill({contentType:'application/javascript',body:'('+fixtureBootstrap.toString()+')('+JSON.stringify(data)+',"member");'});
    }
    return route.continue();
   });
   await page.goto(origin+'/programs/assembly/2026/?tab='+encodeURIComponent('예산안'));
   await page.getByRole('heading',{name:'총회예산안',exact:true}).waitFor();
   if(state==='released')await page.locator('table.budget').waitFor();
   else{await page.getByText('정회원 확인 또는 자료 공개 상태를 확인해 주세요.').waitFor();assert.equal(await page.locator('table.budget').count(),0);}
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(errors,[]);await page.close();console.log('MATERIALS_UI_PASS',width,state);
  }
 }
 for(const width of [320,390,768,1280]){
  const page=await browser.newPage({viewport:{width,height:800}});
  await page.clock.setFixedTime(new Date('2026-11-30T03:00:00Z'));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.pathname.endsWith('/rest/v1/rpc/cgma_programs_public'))return route.fulfill({json:[
      {id:'live',title:'테스트 진행 행사',status:'모집중',starts_on:'2026-11-29',ends_on:'2026-12-01',apply_url:'/programs/live/',is_public:true},
      {id:'soon',title:'테스트 예정 행사',status:'준비',starts_on:'2026-12-16',ends_on:'2026-12-16',is_public:true},
      {id:'past',title:'테스트 종료 행사',status:'모집중',ends_on:'2026-10-28',apply_url:'/festival/2026/apply/',is_public:true},
      {id:'private',title:'테스트 비공개 행사',status:'모집중',is_public:false}
    ]});
    if(u.origin!==origin)return route.abort();
    if(route.request().resourceType()==='script'&&!['/cgma-home-nav.js','/cgma-programs.js','/site-path.js','/cgma-meeting-opt-in.js'].includes(u.pathname))return route.fulfill({contentType:'application/javascript',body:''});
    return route.continue();
  });
  await page.goto(origin+'/');
  await page.getByText('테스트 진행 행사',{exact:true}).waitFor();
  const fit=async label=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' home '+label+' horizontal overflow');
  const header=page.locator('.header .cgma-header-tabs');
  assert.equal(await header.locator('a').count(),9);
  assert.equal(await page.locator('.cgma-section-tabs').count(),0);
  assert.equal(await page.locator('.cgma-home-quick').isVisible(),false);
  assert.equal(await page.locator('.cgma-mobile-dock').isVisible(),false);
  assert.equal(await page.locator('[data-home-event-tabs]').isVisible(),false);
  assert.equal(await page.getByText('테스트 종료 행사',{exact:true}).count(),0);
  await fit('initial');
  await header.getByText('행사·참여',{exact:true}).click();
  assert.equal(await page.locator('body').getAttribute('data-home-view'),'events');
  assert.equal(await page.locator('.cgma-home-stage').isVisible(),false);
  await page.locator('#home-event-soon').click();
  assert.ok(await page.getByText('테스트 예정 행사',{exact:true}).isVisible());
  await page.locator('#home-event-past').click();
  assert.ok(await page.getByText('테스트 종료 행사',{exact:true}).isVisible());
  assert.equal(await page.locator('#home-event-panel .cgp-list-link').count(),0);
  await fit('events');
  await header.getByText('홈',{exact:true}).click();
  assert.ok(await page.locator('.cgma-home-stage').isVisible());
  assert.equal(await page.locator('.cgma-festival-alert').isVisible(),false);
  assert.equal(await page.locator('.cgma-home-quick').isVisible(),false);
  assert.equal(await page.locator('[data-home-event-tabs]').isVisible(),false);
  assert.equal(await page.getByText('테스트 비공개 행사',{exact:true}).count(),0);
  assert.equal(await page.locator('iframe[src*="meet.jit.si"]').count(),0);
  await header.getByText('온라인 소통',{exact:true}).click();
  assert.equal(await page.locator('iframe[src*="meet.jit.si"]').count(),0);
  await page.getByRole('button',{name:'화상회의 참여하기',exact:true}).click();
  assert.equal(await page.locator('iframe[src*="meet.jit.si"]').count(),1);
  await page.getByRole('button',{name:'회의실 연결 종료',exact:true}).click();
  assert.equal(await page.locator('iframe[src*="meet.jit.si"]').count(),0);
  await page.getByRole('button',{name:'화상회의 참여하기',exact:true}).click();
  await header.getByText('홈',{exact:true}).click();
  await page.locator('iframe[src*="meet.jit.si"]').waitFor({state:'detached'});
  console.log('MEETING_OPT_IN_PASS',width);
  assert.deepEqual(errors,[]);await page.close();console.log('HOME_HEADER_PASS',width);
 }
 console.log('CGMA_ASSEMBLY_BROWSER_FIXTURE_PASS');
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
