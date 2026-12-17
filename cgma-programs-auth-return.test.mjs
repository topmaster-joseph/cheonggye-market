import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('./cgma-programs.js',import.meta.url),'utf8');
const sdkImport="import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')";
assert.ok(source.includes(sdkImport),'production uses the shared Supabase SDK');
const testSource=source.replace(sdkImport,'loadSdk()');
const KEY='sb-renzehysxirjilvdxacv-auth-token';
const fresh=()=>({access_token:'mock-access-token-'.repeat(5),refresh_token:'mock-refresh',expires_at:Math.floor(Date.now()/1000)+3600});

function setup({href='https://cgma.or.kr/programs/ai-marketing-2026/#manage',stored=null,verifyError=false,refresh=false,rosterResponse=null,rsvpResponse=null}={}){
  let current=new URL(href);
  const storage=new Map();
  if(stored)storage.set(KEY,JSON.stringify(stored));
  const calls=[],replacements=[],verified=[];
  let sdkLoads=0;
  const localStorage={
    getItem:key=>storage.get(key)||null,
    setItem:(key,val)=>storage.set(key,String(val)),
    removeItem:key=>storage.delete(key)
  };
  const location={
    get href(){return current.href},
    get pathname(){return current.pathname},
    get hash(){return current.hash},
    get origin(){return current.origin}
  };
  const history={replaceState(_state,_title,to){replacements.push(to);current=new URL(to,current.origin)}};
  const document={title:'CGMA',readyState:'loading',addEventListener(){}};
  const window={};
  const loadSdk=async()=>{
    sdkLoads++;
    return {createClient:()=>({auth:{
      async verifyOtp(request){
        verified.push(request);
        if(verifyError)return {data:null,error:new Error('expired')};
        const session=fresh();
        localStorage.setItem(KEY,JSON.stringify(session));
        return {data:{session},error:null};
      },
      async getSession(){
        if(!refresh)return {data:{session:null},error:new Error('no-session')};
        const session=fresh();
        localStorage.setItem(KEY,JSON.stringify(session));
        return {data:{session},error:null};
      }
    }})};
  };
  const fetch=async (url,opts)=>{
    calls.push({url,opts});
    if(url==='/api/control/storage/google/cheonggye-members/self'&&rosterResponse)return {status:rosterResponse.status,json:async()=>rosterResponse.data};
    if(url.endsWith('/functions/v1/membership-api/cgma-assembly-2026-rsvp')&&rsvpResponse)return {ok:rsvpResponse.status===200,status:rsvpResponse.status,json:async()=>rsvpResponse.data};
    return {ok:true,json:async()=>true};
  };
  runInNewContext(testSource,{
    document,window,location,history,localStorage,loadSdk,fetch,
    URL,URLSearchParams,AbortController,setTimeout,clearTimeout,
    console:{warn(){},error(){}}
  });
  return {api:window.CGMA_PROGRAMS,location,calls,replacements,verified,get sdkLoads(){return sdkLoads}};
}

test('management deep link stores view in allowlisted return_to query, not a fragile hash',()=>{
  const h=setup();
  const auth=new URL(h.api.loginUrl());
  assert.equal(auth.origin,'https://ekodi.kr');
  assert.equal(auth.pathname,'/auth/');
  assert.equal(auth.searchParams.get('site'),'cgma');
  assert.equal(auth.searchParams.get('direct'),'1');
  const back=new URL(auth.searchParams.get('return_to'));
  assert.equal(back.origin,'https://cgma.or.kr');
  assert.equal(back.pathname,'/programs/ai-marketing-2026/');
  assert.equal(back.searchParams.get('ekodi_return'),'manage');
  assert.equal(back.hash,'');
});

test('central handoff consumes OTP before checking admin and restores #manage',async()=>{
  const h=setup({href:'https://cgma.or.kr/programs/ai-marketing-2026/?ekodi_return=manage#ekodi_token=one-time-code&ekodi_type=email'});
  assert.equal(await h.api.isAdmin(),true);
  assert.equal(h.location.hash,'#manage');
  assert.equal(new URL(h.location.href).searchParams.has('ekodi_return'),false);
  assert.equal(h.replacements.length,1);
  assert.ok(!h.replacements[0].includes('one-time-code'),'one-time OTP was removed from browser history');
  assert.equal(h.verified.length,1);
  assert.equal(h.verified[0].token_hash,'one-time-code');
  assert.equal(h.calls.length,1);
  assert.match(h.calls[0].url,/cgma_is_site_admin$/);
  assert.equal(h.calls[0].opts.headers.authorization,'Bearer '+JSON.parse(JSON.stringify(fresh())).access_token);
  assert.equal(h.api.authError(),'');
});

test('invalid/expired handoff fails closed without sending an admin request',async()=>{
  const h=setup({href:'https://cgma.or.kr/programs/ai-marketing-2026/?ekodi_return=manage#ekodi_token=expired',verifyError:true});
  assert.equal(await h.api.isAdmin(),false);
  assert.equal(h.calls.length,0);
  assert.equal(h.location.hash,'#manage');
  assert.match(h.api.authError(),/다시 시도/);
});

test('expired but refreshable site session gets a fresh token',async()=>{
  const h=setup({stored:{access_token:'expired-access-token-'.repeat(5),refresh_token:'existing-refresh',expires_at:1},refresh:true});
  assert.equal(await h.api.isAdmin(),true);
  assert.equal(h.sdkLoads,1);
  assert.equal(h.calls.length,1);
  assert.match(h.calls[0].opts.headers.authorization,/^Bearer mock-access-token-/);
});

test('guest page does not load auth SDK or call any private RPC',async()=>{
  const h=setup({href:'https://cgma.or.kr/programs/ai-marketing-2026/'});
  assert.equal(await h.api.isAdmin(),false);
  assert.equal(h.sdkLoads,0);
  assert.equal(h.calls.length,0);
});

test('cancelled login recovers manage view and provides a retry message',async()=>{
  const h=setup({href:'https://cgma.or.kr/programs/ai-marketing-2026/?ekodi_return=manage'});
  assert.equal(await h.api.isAdmin(),false);
  assert.equal(h.location.hash,'#manage');
  assert.match(h.api.authError(),/다시 로그인/);
});


test('CGMA AI marketing entry links never refer to auth subdomains',()=>{
  const pages=[
    './cgma-programs.js',
    './programs/ai-marketing-2026/app.js',
    './programs/ai-marketing-2026/index.html',
    './programs/ai-marketing-2026/manage/index.html'
  ];
  for(const page of pages){
    const content=readFileSync(new URL(page,import.meta.url),'utf8');
    assert.ok(content.includes('https://ekodi.kr/auth/'),page+' must use canonical EKODI authentication');
    assert.doesNotMatch(content,/https?:\/\/auth\.ekodi\.kr(?:\/|\?|["'])/i,page+' must not use legacy auth hostname');
  }
});

test('assembly uses multi-login choice while preserving exact participation tab',()=>{
 const h=setup({href:'https://ekodi.kr/cgma/programs/assembly/2026/?tab='+encodeURIComponent('참여신청')});
 const auth=new URL(h.api.loginUrl({selectProvider:true}));
 assert.equal(auth.searchParams.get('site'),'cgma');
 assert.equal(auth.searchParams.has('direct'),false);
 assert.equal(new URL(auth.searchParams.get('return_to')).searchParams.get('tab'),'참여신청');
});
test('roster client requires canonical origin and authenticated session',async()=>{
 const a=setup({stored:fresh()});assert.equal((await a.api.rosterSelf()).status,'unavailable');assert.equal(a.calls.length,0);
 const b=setup({href:'https://ekodi.kr/cgma/programs/assembly/2026/'});assert.equal((await b.api.rosterSelf()).status,'identity_required');assert.equal(b.calls.length,0);
});
test('roster response exposes only required own profile; claim sends only three fields',async()=>{
 const href='https://ekodi.kr/cgma/programs/assembly/2026/';
 const profile={storeId:'fixture-store',store:'시험 상가',name:'시험 회원',phone:'01000000000'};
 const a=setup({href,stored:fresh(),rosterResponse:{status:200,data:{status:'confirmed',profile:{...profile,privateNote:'hidden'}}}});
 assert.deepEqual(JSON.parse(JSON.stringify(await a.api.rosterSelf())),{status:'confirmed',profile});
 assert.match(a.calls[0].opts.headers.authorization,/^Bearer mock-access-token-/);
 assert.equal(a.calls[0].opts.cache,'no-store');
 const b=setup({href,stored:fresh(),rosterResponse:{status:202,data:{status:'review_pending',private:'hidden'}}});
 assert.deepEqual(JSON.parse(JSON.stringify(await b.api.rosterSelf({...profile,role:'admin'}))),{status:'review_pending'});
 assert.deepEqual(JSON.parse(b.calls[0].opts.body),{store:profile.store,name:profile.name,phone:profile.phone});
});
test('invalid response does not confirm membership',async()=>{
 const h=setup({href:'https://ekodi.kr/cgma/programs/assembly/2026/',stored:fresh(),rosterResponse:{status:200,data:{status:'confirmed',profile:{store:'only'}}}});
 assert.equal((await h.api.rosterSelf()).status,'unavailable');
});

test('verified participation saves only through the existing member broker',async()=>{
 const h=setup({href:'https://ekodi.kr/cgma/programs/assembly/2026/',stored:fresh(),rsvpResponse:{status:200,data:{ok:true,status:'saved'}}});
 assert.equal(await h.api.verifiedRsvp({choice:'참석',publishedRevision:7,storeId:'fixture',name:'시험 회원',phone:'01000000000',participationType:'self',role:'forged'}),true);
 assert.equal(h.calls.length,1);
 assert.match(h.calls[0].url,/functions\/v1\/membership-api\/cgma-assembly-2026-rsvp$/);
 assert.deepEqual(JSON.parse(h.calls[0].opts.body),{choice:'참석',publishedRevision:7,storeId:'fixture',name:'시험 회원',phone:'01000000000',participationType:'self'});
 assert.equal(h.calls[0].opts.cache,'no-store');
});
test('verified decline is minimal and conflict is not success',async()=>{
 const h=setup({href:'https://ekodi.kr/cgma/programs/assembly/2026/',stored:fresh(),rsvpResponse:{status:409,data:{status:'store_already_registered'}}});
 await assert.rejects(()=>h.api.verifiedRsvp({choice:'불참',publishedRevision:7,name:'private',phone:'01000000000',storeId:'private'}),e=>e.code==='store_already_registered');
 assert.deepEqual(JSON.parse(h.calls[0].opts.body),{choice:'불참',publishedRevision:7});
});
