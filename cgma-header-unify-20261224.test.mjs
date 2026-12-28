import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('./'+p,import.meta.url),'utf8');
// CGMA-HEADER-UNIFY-001 (2026-12-24 회장 지시): 사이트명은 항상, 로그인 전 「로그인」, 로그인 후 「사용자명·로그아웃」만, 모든 화면 같은 머리.
const PAGES=['index.html','member/index.html','programs/index.html','resource/index.html','mascot/index.html','verify/index.html','programs/ai-marketing-2026/index.html','programs/mnu-accelerator-2026/index.html','programs/assembly/2026/index.html','programs/shorts-2026/index.html'];
const header=p=>read(p).match(/<header class="header cgma-shared-header"[\s\S]*?<\/header>/)?.[0];
const labels=h=>[...h.matchAll(/<(a|button|b)\b[^>]*>([^<\s][^<]*)</g)].map(m=>m[2]);
const hashes=h=>[...h.matchAll(/href="[^"#]*(#[^"]+)"/g)].map(m=>m[1]).filter(x=>x!=='#top');

test('every user page has the same header: site name, 로그인 only, same menus in the same order',()=>{
  const base=header('index.html');
  assert.deepEqual(labels(base),['청계면상인회','로그인','상인회 소개','상권지도','일정','공지·소식','더보기','행사·참여','온라인 소통','회원·가입']);
  for(const p of PAGES){const h=header(p);assert.ok(h,p);assert.deepEqual(labels(h),labels(base),p);assert.deepEqual(hashes(h),hashes(base),p);
    assert.doesNotMatch(h,/Google|구글|내 계정|정회원 신청|화면에서 관리|#resources/,p);
    assert.match(read(p),/cgma-header\.css\?v=20261224-header"[^>]*>\n<\/head>/,p+' 마지막 스타일');
    assert.match(read(p),/cgma-mypage-nav\.js\?v=20261224-header/,p);}
});
test('stylesheet never hides or shrinks the site name',()=>{
  const css=read('cgma-header.css');
  assert.match(css,/\.brand b\{display:inline!important;visibility:visible!important/);
  for(const f of ['cgma-header.css','cgma-compact-ui.css'])assert.doesNotMatch(read(f),/\.brand b\{display:none/,f);
});

function boot({session=null,path='/cgma/',fetchImpl=async()=>({ok:true,json:async()=>({})})}={}){
  const store=new Map();const K='sb-renzehysxirjilvdxacv-auth-token';if(session)store.set(K,JSON.stringify(session));
  const listeners={};const fetched=[];const moves=[];
  const node=tag=>({tag,dataset:{},attrs:{},children:[],events:{},textContent:'',setAttribute(k,v){this.attrs[k]=v},addEventListener(t,f){this.events[t]=f},replaceChildren(...n){this.children=n}});
  const tools=node('div');
  const location={hostname:'ekodi.kr',origin:'https://ekodi.kr',pathname:path,search:'?tab=stores',hash:'',reload:()=>moves.push('reload'),assign:u=>moves.push(u)};
  const document={readyState:'complete',querySelector:s=>s.includes('cgma-header-tools')?tools:null,querySelectorAll:()=>[],getElementById:()=>null,createElement:node,addEventListener(){}};
  const localStorage={get length(){return store.size},key:i=>[...store.keys()][i],getItem:k=>store.get(k)??null,removeItem:k=>store.delete(k),setItem:(k,v)=>store.set(k,v)};
  const window={addEventListener:(t,f)=>{listeners[t]=f}};
  vm.runInNewContext(read('cgma-mypage-nav.js'),{window,document,location,localStorage,URLSearchParams,Date,JSON,Element:class{},fetch:async(...a)=>{fetched.push(a);return fetchImpl(...a)}});
  return {tools,store,listeners,fetched,moves,texts:()=>tools.children.map(n=>n.textContent)};
}
const live=()=>({access_token:'a'.repeat(30),refresh_token:'r',expires_at:Date.now()/1000+3600,user:{email:'sample.merchant.kim@example.com',user_metadata:{}}});

test('signed out → 로그인 하나, 로그인 뒤 보던 화면으로 복귀',()=>{
  const p=boot({path:'/cgma/my/'});assert.deepEqual(p.texts(),['로그인']);
  assert.equal(p.tools.children[0].href,'https://ekodi.kr/auth/?site=cgma&direct=1&return_to='+encodeURIComponent('https://ekodi.kr/cgma/my/?tab=stores'));
});
test('signed in → 사용자명(마이페이지) · 로그아웃만',()=>{
  const p=boot({session:live()});assert.deepEqual(p.texts(),['sample.merchant.kim','로그아웃']);
  assert.equal(p.tools.children[0].href,'/cgma/my/');
});
test('expired session without refresh is shown as signed out; other-tab logout repaints',()=>{
  const dead=live();dead.expires_at=1;delete dead.refresh_token;assert.deepEqual(boot({session:dead}).texts(),['로그인']);
  const p=boot({session:live()});p.store.clear();p.listeners.storage({key:null});assert.deepEqual(p.texts(),['로그인']);
});
test('logout clears this browser even when the server call fails',async()=>{
  const p=boot({session:live(),fetchImpl:async()=>{throw Error('offline')}});
  p.tools.children[1].events.click({preventDefault(){}});await null;
  assert.equal(p.store.size,0);assert.deepEqual(p.moves,['reload']);assert.match(p.fetched[0][0],/\/auth\/v1\/logout\?scope=local$/);
  const my=boot({session:live(),path:'/cgma/my/'});my.tools.children[1].events.click({preventDefault(){}});assert.deepEqual(my.moves,['/cgma/']);
});
