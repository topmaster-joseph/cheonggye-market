// Isolated UI test: local static source and synthetic read-only role fixtures. Never calls production.
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {resolve,sep}=require('node:path');
const assert=require('node:assert/strict');
const root=process.cwd();
const sql=readFileSync(resolve(root,'migrations/supabase/20261130_cgma_assembly_2026_proposal.sql'),'utf8');
const draft=JSON.parse(sql.match(/values\(1,'(\{[^\n]+\})'::jsonb\)/i)[1]);
const published={title:draft.title,date:'2026-12-16',start:draft.start,end:draft.end,venue:draft.venue,audience:draft.audience,gift:'온누리상품권',agenda:draft.agenda,revision:3};
const fixtures={
 officer:{role:'officer',revision:10,draft,published,survey:{open:true,own:'2026-12-16',counts:{'2026-12-16':1,'2026-12-17':0}},opinions:[],preparation:{bylaws:{done:true,owner:'테스트 담당',due:'2026-12-03'}},documents:{},attendance:{current:{choice:'참석',approved:true,present:false,paid:false,revision:3},obsolete:{choice:'참석',approved:true,present:false,paid:false,revision:2}}},
 member:{role:'member',published,survey:{open:true,own:'2026-12-17'},opinions:[],attendance:{choice:'참석',revision:2}},
 anonymous:{role:'anonymous',published:null,opinions:[]}
};
function fixtureBootstrap(data,role){window.CGMA_PROGRAMS={esc:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),whenAuthReady:async()=>{},currentUser:async()=>role==='anonymous'?null:{id:'fixture'},rpc:async fn=>{if(fn!=='cgma_assembly_2026_read')throw Error('writes disabled in fixture');return data;},route:v=>v,loginUrl:()=>'/test-login'};}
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
  for(const role of ['officer','member','anonymous']){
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
   if(role!=='anonymous'){await page.getByRole('button',{name:'개최일 설문',exact:true}).click();assert.equal(await page.locator('input[type=radio][name=date]').count(),2);assert.equal(await page.locator('input[type=radio][name=date]:checked').count(),1);assert.equal(await page.getByText('임원 전용 집계').count(),role==='officer'?1:0);await fit('survey');await page.getByRole('button',{name:role==='officer'?'기본계획':'총회안내',exact:true}).click();}
   if(role==='officer'){
    assert.equal(await page.locator('input[name=count]').inputValue(),'50');
    const opts=await page.locator('select[name=date] option').evaluateAll(x=>x.map(o=>o.value));assert.deepEqual(opts,['','2026-12-16','2026-12-17']);
    await page.getByRole('button',{name:'준비관리',exact:true}).click();
    assert.equal(await page.locator('details.prep-item').count(),6);
    assert.equal(await page.locator('details[open]').count(),0);
    await page.locator('details.prep-item summary').first().click();
    assert.equal(await page.locator('details[open]').count(),1);await fit('preparation');
    await page.getByRole('button',{name:'참석관리',exact:true}).click();
    assert.equal(await page.locator('[data-action=checkin]').count(),1);
    assert.ok(await page.getByText('이전 공개본 신청 기록').isVisible());
    await fit('attendance');
    await page.getByRole('button',{name:'예산관리',exact:true}).click();assert.ok(await page.getByText('총 예산 700,000원').isVisible());
    await page.reload();assert.ok(await page.getByText('총 예산 700,000원').isVisible());
   }else if(role==='member'){
    assert.equal(await page.getByRole('button',{name:'준비관리',exact:true}).count(),0);
    await page.getByRole('button',{name:'참석신청',exact:true}).click();assert.ok(await page.getByText('총회 안내가 변경되었습니다. 새 일정에 다시 신청해 주세요.').isVisible());await fit('rsvp');
   }else{
    assert.equal(await page.getByRole('button',{name:'참석신청',exact:true}).count(),0);
    assert.ok(await page.getByText('확정된 계획이 아직 공개되지 않았습니다.').isVisible());
    assert.equal(await page.getByText('비비큐 무안청계점').count(),0);
   }
   assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,role);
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
