// 2026-12-29 회장 지시: 일정이 끝난 총회는 신청 카드가 아니라 「종료」 목록 한 줄로 자동 전환된다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('./cgma-assembly-entry.js',import.meta.url),'utf8');
async function run(iso){
  const events=[],cards=[];
  const el=()=>({dataset:{},append(){}, insertAdjacentElement(_,n){cards.push(n)}});
  const root={querySelector:s=>s==='h1,h2'?el():null,prepend:n=>cards.push(n),dispatchEvent:e=>events.push(e)};
  class D extends Date{static now(){return new globalThis.Date(iso).getTime()}constructor(...a){a.length?super(...a):super(D.now())}}
  const published={title:'총회',date:'2026-12-17',start:'15:00',end:'16:00',venue:'센터',venueConfirmed:true};
  const P={whenAuthReady:async()=>{},currentUser:async()=>null,rpc:async()=>({role:'anonymous',published}),route:v=>v};
  vm.runInNewContext(src,{window:{CGMA_PROGRAMS:P},document:{querySelector:()=>root,createElement:el},Date:D,Intl,
    Event:class{constructor(t){this.type=t}},CustomEvent:class{constructor(t,o){this.type=t;this.detail=o.detail}}});
  await new Promise(r=>setTimeout(r,10));
  return {events,cards};
}
test('before and during the meeting the sign-up card stays',async()=>{
  let r=await run('2026-12-16T12:00:00+09:00');assert.equal(r.cards[0].dataset.publicPhase,'soon');
  r=await run('2026-12-17T15:59:00+09:00');assert.equal(r.cards[0].dataset.publicPhase,'now');
});
test('from the end time on it becomes one ended row, without a card',async()=>{
  for(const t of ['2026-12-17T16:00:00+09:00','2026-12-18T00:10:00+09:00','2026-12-29T17:00:00+09:00']){
    const r=await run(t);assert.equal(r.cards.length,0,t);
    assert.equal(r.events[0].type,'cgma-assembly-ended');assert.equal(r.events[0].detail.phase,'past');
  }
});
