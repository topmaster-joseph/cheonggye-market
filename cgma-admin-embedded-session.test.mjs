import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// The EKODI site admin embeds each 상인회 panel and shares its session through postMessage.
const html=readFileSync(new URL('./admin/index.html',import.meta.url),'utf8');
const authScript=html.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/)[1];

test('embedded panel announces ready, accepts the parent session only from the same origin, then authorizes',async()=>{
  const elements=new Map();const el=s=>{if(!elements.has(s))elements.set(s,{hidden:true,textContent:'',title:'',href:''});return elements.get(s)};
  const listeners=[],posted=[],apiCalls=[];
  const parent={postMessage(data,origin){posted.push({data,origin})}};
  const window={parent,CGMA_ROUTE:{route:p=>p},dispatchEvent(){return true},addEventListener(type,fn){if(type==='message')listeners.push(fn)},removeEventListener(){},
    supabase:{createClient(){return {auth:{async getSession(){return {data:{session:null}}},async verifyOtp(){return {error:null}}}}}}};
  const document={title:'',documentElement:{scrollHeight:900,dataset:{},classList:{_s:new Set(),add(c){this._s.add(c)},contains(c){return this._s.has(c)}}},body:{scrollHeight:900},addEventListener(){},querySelector:el};
  const location=new URL('https://cgma.or.kr/cgma/operations-admin/?inline=1&section=memberReview');
  const fetch=async(url,options)=>{apiCalls.push({url,options});return {ok:true,json:async()=>({allowed:true,authority:'platform'})}};
  runInNewContext(authScript,{window,document,location,history:{replaceState(){}},URL,URLSearchParams,Event:class{constructor(t){this.type=t}},requestAnimationFrame:fn=>fn(),fetch,console:{error(){}},setTimeout,clearTimeout,ResizeObserver:class{observe(){}}});
  await new Promise(r=>setImmediate(r));
  assert.equal(posted[0].data.type,'ekodi:cgma-admin:ready');assert.equal(posted[0].data.section,'memberReview');assert.equal(posted[0].origin,'https://cgma.or.kr');
  for(const fn of listeners)fn({origin:'https://evil.example',source:parent,data:{type:'ekodi:cgma-admin:session',accessToken:'stolen-token-0123456789'}});
  for(const fn of listeners)fn({origin:'https://cgma.or.kr',source:parent,data:{type:'ekodi:cgma-admin:session',accessToken:'parent-token-0123456789'}});
  for(let i=0;i<4;i++)await new Promise(r=>setImmediate(r));
  assert.equal(apiCalls.length,1);
  assert.equal(apiCalls[0].url,'/api/admin-session');
  assert.equal(apiCalls[0].options.headers.Authorization,'Bearer parent-token-0123456789');
  assert.equal(el('#adminApp').hidden,false);
  assert.ok(posted.some(p=>p.data.type==='ekodi:cgma-admin:height'),'panel height is reported to the parent');
});
