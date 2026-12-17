// 정회원 상가 실시간 확인(/verify/)과 명패 인쇄 화면 계약 테스트
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const js=readFileSync(new URL('./verify-member.js',import.meta.url),'utf8');
const html=readFileSync(new URL('./verify/index.html',import.meta.url),'utf8');
const plate=readFileSync(new URL('./verify/plate/index.html',import.meta.url),'utf8');
const home=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const items=[
  {id:'cgma-001',name:'메가커피 목포대점',industry:'카페',address:'승달산길 39',phone:'061-452-0000',membership:'regular'},
  {id:'cgma-002',name:'BBQ치킨',industry:'치킨',address:'승달산길 51',membership:'associate'},
];
const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));

function boot(search,degraded=false){
  const els={};
  for(const id of ids)els[id]={id,href:'',value:'',textContent:'',innerHTML:'',insertAdjacentHTML(){},addEventListener(t,f){this['on'+t]=f}};
  const ctx={URLSearchParams,AbortController,setTimeout,clearTimeout,Date,
    location:{search},window:{},document:{readyState:'complete',getElementById:id=>els[id]||null},
    fetch:async()=>({ok:true,json:async()=>({items,degraded})})};
  vm.runInNewContext(js,ctx);
  return {els,ctx};
}
const tick=()=>new Promise(r=>setTimeout(r,20));

test('명패 QR(id)로 들어오면 정회원 도장과 실시간 확인 시각이 보인다',async()=>{
  const {els}=boot('?id=cgma-001');await tick();
  assert.doesNotMatch(els.verifyResult.innerHTML,/회비를 내고/);
  assert.match(els.verifyResult.innerHTML,/verify-seal/);
  assert.match(els.verifyResult.innerHTML,/href="tel:0614520000"/);
  assert.match(els.verifyResult.innerHTML,/실시간 확인 · \d{4}\.\d{2}\.\d{2} \d{2}:\d{2}/);
  assert.match(els.verifyCount.textContent,/정회원 1곳/);
});
test('준회원은 정회원 아님으로 표시되고 가입 안내가 붙는다',async()=>{
  const {els}=boot('?id=cgma-002');await tick();
  assert.match(els.verifyResult.innerHTML,/정회원 아님/);
  assert.doesNotMatch(els.verifyResult.innerHTML,/verify-seal/);
});
test('명단에 없는 점포는 찾지 못함으로 표시된다',async()=>{
  const {els}=boot('?id=fake-999');await tick();
  assert.match(els.verifyResult.innerHTML,/찾지 못했습니다/);
});
test('검색은 띄어쓰기·대소문자와 무관하게 상호를 찾는다',async()=>{
  const {els}=boot('?q=메가 커피');await tick();
  assert.match(els.verifyResult.innerHTML,/메가커피 목포대점/);
});
test('상호의 HTML은 이스케이프된다',()=>{
  const {ctx}=boot('');
  const out=ctx.window.CGMA_VERIFY.card({name:'<img src=x>',membership:'regular'},new Date());
  assert.doesNotMatch(out,/<img src=x>/);
});
test('연락처가 없으면 전화 버튼을 만들지 않는다',async()=>{
  const {els}=boot('?id=cgma-002');await tick();
  assert.doesNotMatch(els.verifyResult.innerHTML,/verify-tel/);
});
test('홈에 정회원 확인 진입 링크가 있고, 명패는 정회원만 발급한다',()=>{
  assert.match(home,/href="verify\/"/);
  assert.match(plate,/membership==='regular'/);
  assert.doesNotMatch(html,/verify-how/);
  assert.match(plate,/cgma\.or\.kr\/verify\/\?id=/);
});

test('degraded roster cannot issue a real-time regular-member seal or plate',async()=>{
 const {els}=boot('?id=cgma-001',true);await tick();
 assert.match(els.verifyResult.innerHTML,/실시간 명단 확인을 할 수 없습니다/);
 assert.doesNotMatch(els.verifyResult.innerHTML,/verify-seal/);
 assert.match(plate,/if\(data\.degraded\)throw/);
});