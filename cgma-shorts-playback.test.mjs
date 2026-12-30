// 카카오톡 안의 브라우저에서 입상작 영상이 재생되지 않던 문제(2026-12-29)의 재발 방지 검사.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const js=fs.readFileSync('programs/shorts-2026/app.js','utf8'),html=fs.readFileSync('programs/shorts-2026/index.html','utf8');
const ID='1HstM_JUwFbFTybWLnA5ZfMnYb6seEOam';
function run(ua,hash='',yt,items=[],width=320){
 const el=()=>{const e={dataset:{},children:[],on:{},classList:{toggle(){},remove(){}},setAttribute(){},addEventListener(t,f){e.on[t]=f},append(...c){e.children.push(...c)},replaceChildren(...c){e.children=c},showModal(){e.open=true},close(){e.open=false}};return e};
 const ids={},btn=el();btn.dataset={video:ID,title:'새로고침',import:'cgma-shorts-2026-public-grand',shape:'tall',...(yt?{youtube:yt}:{})};
 const location={href:'https://cgma.or.kr/programs/shorts-2026/'+hash,hash};
 const document={getElementById:i=>ids[i]??=el(),createElement:t=>Object.assign(el(),{tag:t}),querySelectorAll:q=>q==='.sh-play'?[btn]:[]};
 vm.runInNewContext(js,{document,location,navigator:{userAgent:ua},Image:class{naturalWidth=width;set src(v){this.onload?.()}},fetch:async()=>({ok:true,json:async()=>({items})}),encodeURIComponent});
 return{ids,btn,location};
}
test('일반 브라우저는 팝업에서 바로 재생한다',()=>{
 const r=run('Mozilla/5.0 Chrome/140');r.btn.on.click();
 assert.equal(r.ids.shFrame.children[0].tag,'iframe');assert.match(r.ids.shFrame.children[0].src,new RegExp(ID+'/preview$'));assert.match(r.location.href,/^https:/);
});
test('카카오톡에서는 기본 브라우저로 같은 영상을 열고 버튼을 남긴다',()=>{
 const r=run('Mozilla/5.0 (Linux; Android 16; wv) KAKAOTALK 26.1');r.btn.on.click();
 assert.equal(r.location.href,'kakaotalk://web/openExternal?url='+encodeURIComponent('https://cgma.or.kr/programs/shorts-2026/#play='+ID));
 const [,go,here]=r.ids.shFrame.children[0].children;assert.equal(go.href,r.location.href);
 here.on.click();assert.equal(r.ids.shFrame.children[0].tag,'iframe');
});
test('넘어온 주소는 등록된 영상만 자동으로 연다',()=>{
 assert.equal(run('Chrome','#play='+ID).ids.shDialog.open,true);
 assert.ok(!run('Chrome','#play=unknown').ids.shDialog.open);
 assert.ok(!run('KAKAOTALK','#play='+ID).ids.shDialog.open);
 assert.ok(html.includes(`data-video="${ID}"`));
});
test('유튜브 주소가 있으면 카카오톡에서도 팝업에서 바로 재생한다',()=>{
 for(const ua of ['Chrome','KAKAOTALK 26.1']){const r=run(ua,'','abcdefghijk');r.btn.on.click();const f=r.ids.shFrame.children[0];
  assert.equal(f.tag,'iframe');assert.match(f.src,/^https:\/\/www\.youtube\.com\/embed\/abcdefghijk\?/);assert.equal(f.referrerPolicy,'strict-origin-when-cross-origin');
  assert.match(r.location.href,/^https:/);assert.equal(r.ids.shOpen.href,'https://youtu.be/abcdefghijk')}
});
test('유튜브에 올라간 영상만 자동으로 바꾸고, 볼 수 없으면 드라이브로 남긴다',async()=>{
 const item=(key,url='https://www.youtube.com/watch?v=abcdefghijk',status='done')=>[{key,status,url}];const wait=()=>new Promise(r=>setTimeout(r,10));
 for(const [items,width,want] of [[item('cgma-shorts-2026-public-grand'),320,'abcdefghijk'],[item('cgma-shorts-2026-public-grand'),120,undefined],[item('other'),320,undefined],[item('cgma-shorts-2026-public-grand','https://evil.example/x'),320,undefined],[item('cgma-shorts-2026-public-grand',undefined,'failed'),320,undefined]]){
  const r=run('Chrome','',undefined,items,width);await wait();assert.equal(r.btn.dataset.youtube,want)}
 const old=run('Chrome','','oldoldoldol',item('cgma-shorts-2026-public-grand'));await wait();assert.equal(old.btn.dataset.youtube,'abcdefghijk');
 assert.ok([...html.matchAll(/data-import="([^"]+)"/g)].every(m=>m[1].startsWith('cgma-shorts-2026-public-')));
});
test('입상작 6편은 상인회 유튜브 주소를 갖고, 카카오톡에서도 링크로 바로 열린다',()=>{
 assert.equal(new Set([...html.matchAll(/data-youtube="([\w-]{11})"/g)].map(m=>m[1])).size,6);
 const r=run('KAKAOTALK','#play='+ID,'abcdefghijk');assert.equal(r.ids.shDialog.open,true);assert.equal(r.ids.shFrame.children[0].tag,'iframe');
});
