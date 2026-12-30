// 2026-12-29 회장 승인: 정회원·준회원 수는 회비 명단을 따른다. 1~2월 유예, 3월 1일부터 미납 상가는 준회원.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {effectiveMembership,unmatchedStores,yearsFor,kstDate,loadMembership} from './functions/_shared/cgma-membership-sync.js';
import {onRequestGet} from './functions/api/merchants.js';
import {registryStores,registryStores20261230} from './functions/_shared/cgma-registry-stores.js';

const stores=[
  {store:'세븐',address:'',years:[2026]},{store:'세븐',address:'도림리 480-2',years:[2026,2027]},{store:'세븐도림',years:[2026]},
  {store:'메가커피',years:[2026,2027]},{store:'도쿄라멘',years:[2026]},{store:'부리또',years:[2026]},{store:'에이치세무회계',years:[2027]},
  {store:'지난가게',years:[2025]},{store:'새회원',years:[2027]}
];
const m=(id,name,membership='regular')=>({id,name,membership});
const at=(shop,today)=>effectiveMembership(shop,stores,today);

test('유예 기간에는 지난해 정회원을 유지하고 3월 1일에 전환한다',()=>{
  const paid=m('cgma-006','메가커피 목포대점'),unpaid=m('cgma-062','목대부리또'),fresh=m('cgma-thehtax','더 에이치 세무회계','associate');
  for(const d of ['2026-12-29','2027-01-01','2027-02-28'])assert.equal(at(unpaid,d),'regular',d);
  assert.equal(at(unpaid,'2027-03-01'),'associate');
  for(const d of ['2026-12-29','2027-01-01','2027-03-01','2027-12-31'])assert.equal(at(paid,d),'regular',d);
  assert.equal(at(fresh,'2026-12-29'),'regular','12월에 다음 해 회비를 내면 바로 정회원');
  assert.equal(at(m('cgma-055','도쿄라멘3900','associate'),'2026-12-29'),'regular');
  // 다음 해에도 같은 규칙
  assert.equal(at(paid,'2028-02-29'),'regular');assert.equal(at(paid,'2028-03-01'),'associate');
});
test('첫 전환일 전에는 명단에 없는 저장 표시를 낮추지 않고, 그 뒤에는 명단만 따른다',()=>{
  const other=m('x','명단에 없는 가게');
  assert.equal(at(other,'2027-02-28'),'regular');assert.equal(at(other,'2027-03-01'),'associate');assert.equal(at(other,'2028-01-10'),'associate');
  assert.equal(effectiveMembership(other,null,'2027-03-01'),'regular','명단을 못 읽으면 저장 표시');
});
test('같은 상호 「세븐」은 주소로 구분하고 짝 없는 회원은 알려 준다',()=>{
  assert.deepEqual([...yearsFor(m('cgma-007','세븐일레븐 무안목포대점'),stores)],[2026]);
  assert.deepEqual([...yearsFor(m('cgma-010','세븐일레븐 무안도림점'),stores)],[2026]);
  assert.deepEqual([...yearsFor(m('cgma-seven-backgate','세븐일레븐 무안목대후문점'),stores)],[2026,2027]);
  const shops=[m('cgma-007','세븐일레븐 무안목포대점'),m('cgma-010','세븐일레븐 무안도림점'),m('cgma-006','메가커피 목포대점'),m('cgma-055','도쿄라멘3900'),m('cgma-062','목대부리또'),m('cgma-thehtax','더 에이치 세무회계')];
  assert.deepEqual(unmatchedStores(shops,stores,'2027-01-02'),['세븐 (도림리 480-2)','새회원']);
});
test('한국시간 자정에 날짜가 바뀐다',()=>{
  assert.equal(kstDate(Date.parse('2027-02-28T14:59:59Z')),'2027-02-28');assert.equal(kstDate(Date.parse('2027-02-28T15:00:00Z')),'2027-03-01');
});
function d1(sqlite=new DatabaseSync(':memory:')){
  const stmt=(sql,args=[])=>({bind:(...a)=>stmt(sql,a),run:async()=>{const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}},
    first:async()=>sqlite.prepare(sql).get(...args)??null,all:async()=>({results:sqlite.prepare(sql).all(...args)})});
  return {prepare:sql=>stmt(sql)};
}
const full=[...stores,...Array.from({length:20},(_,i)=>({store:'가게'+i,years:[2026]}))];
test('명단 서버가 멈춰도 마지막 명단을 쓰고, 잘린 명단은 받지 않는다',async()=>{
  const db=d1();let body={ok:true,stores:full},status=200;const fetcher=async()=>Response.json(body,{status});
  assert.equal((await loadMembership(db,{fetcher,now:1e12})).stores.length,full.length);
  status=503;assert.equal((await loadMembership(db,{fetcher,now:1e12+36e5})).stores.length,full.length);
  status=200;body={ok:true,stores:stores.slice(0,3)};await loadMembership(db,{fetcher,now:1e12+72e5});
  assert.equal((await loadMembership(db,{fetcher,now:1e12+72e5})).stores.length,full.length);
  assert.equal((await loadMembership(d1(),{fetcher,now:1e12})).stores,null);
});
test('공개 상가 API가 명단을 반영하고, 명단이 없으면 기존 표시를 유지한다',async()=>{
  const call=async f=>(await (await onRequestGet({request:new Request('https://x/api/merchants'),env:{cheonggye_market_notices:d1(),CGMA_MEMBERSHIP_FETCH:f}})).json());
  const on=await call(async()=>Response.json({ok:true,stores:full})),off=await call(async()=>{throw new Error('down')});
  const tokyo=x=>x.items.find(i=>i.id==='cgma-055').membership;
  assert.equal(tokyo(on),'regular');assert.equal(tokyo(off),'associate');assert.equal(on.membershipSync,undefined);
});
test('빈 「신규 점포」만 지우고 세븐 후문점을 한 번 추가한다',async()=>{
  const sql=new DatabaseSync(':memory:'),env={cheonggye_market_notices:d1(sql),CGMA_MEMBERSHIP_FETCH:async()=>{throw new Error('down')}};
  const call=async()=>(await (await onRequestGet({request:new Request('https://x/api/merchants'),env})).json()).items;
  await call();const mark="DELETE FROM cgma_data_migrations WHERE id LIKE '20261229-seven%'",id='ff9730d2-ca87-4cfb-bd00-0ddac1155bd3';
  sql.exec(mark);sql.exec(`INSERT INTO cgma_merchants(id,name) VALUES('${id}','신규 점포')`);
  let rows=await call();assert.ok(!rows.some(r=>r.id===id));assert.equal(rows.filter(r=>r.address==='도림리 480-2'&&r.industry==='편의점').length,1);
  sql.exec(mark);sql.exec(`INSERT INTO cgma_merchants(id,name,address) VALUES('${id}','신규 점포','승달산길 1')`);
  assert.ok((await call()).some(r=>r.id===id),'내용이 채워졌으면 지우지 않는다');
  sql.exec("UPDATE cgma_merchants SET visible=0 WHERE id='cgma-seven-backgate'");assert.ok(!(await call()).some(r=>r.id==='cgma-seven-backgate'),'나중에 숨기면 되살아나지 않는다');
});
test('회원 3단계: 가입한 적 없으면 비회원, 한 번이라도 냈으면 준회원, 회비를 내면 정회원',()=>{
  const none=m('n','처음 보는 가게','none');
  for(const d of ['2026-12-29','2027-03-01'])assert.equal(at(none,d),'none',d);
  assert.equal(effectiveMembership(none,null,'2027-03-01'),'none');
  assert.equal(at(m('p','지난가게','none'),'2026-12-29'),'associate');
  assert.equal(at(m('f','새회원','none'),'2026-12-29'),'regular');
  assert.equal(at(m('a','옛 회원','associate'),'2026-12-29'),'associate','명단에 없는 옛 가입 기록은 유지');
});
test('상가명부 상가를 한 번만 올리고, 폐업 가게는 숨기며, 고친 값은 되돌리지 않는다',async()=>{
  const sql=new DatabaseSync(':memory:'),env={cheonggye_market_notices:d1(sql),CGMA_MEMBERSHIP_FETCH:async()=>{throw new Error('down')}};
  const call=async()=>(await (await onRequestGet({request:new Request('https://x/api/merchants'),env})).json()).items;
  await call();
  // 운영 중인 저장소(옛 표시)에서 전환되는 모습
  sql.exec("DELETE FROM cgma_data_migrations WHERE id IN ('20261229-member-three-tier-v1','20261230-member-followup-v1');DELETE FROM cgma_merchants WHERE source='registry';UPDATE cgma_merchants SET membership='associate' WHERE membership='none';UPDATE cgma_merchants SET visible=1 WHERE id='cgma-051'");
  sql.exec("INSERT INTO cgma_merchants(id,name,membership) VALUES('own','청계약국','regular')");
  const rows=await call(),by=id=>rows.find(r=>r.id===id);
  assert.ok(!by('cgma-051'));assert.equal(by('cgma-057').membership,'none');assert.equal(by('cgma-056').membership,'associate');assert.equal(by('cgma-bbqcg').membership,'none');
  assert.equal(rows.filter(r=>r.name==='청계약국').length,1,'이미 있는 상호는 겹쳐 올리지 않는다');
  assert.equal(rows.filter(r=>r.id.startsWith('cgma-r')).length,registryStores.length+registryStores20261230.length-1);
  assert.equal(new Set(rows.map(r=>r.name.replace(/\s/g,''))).size,rows.length);
  assert.ok([...registryStores,...registryStores20261230].every(r=>r.phone===''&&r.address&&['none','associate'].includes(r.membership)));
  sql.exec("DELETE FROM cgma_merchants WHERE id='cgma-r083'");assert.ok(!(await call()).some(r=>r.id==='cgma-r083'));
});
test('BBQ 무안청계점: 회원은 아니고, 피자마루가 정회원인 동안 지도에서만 정회원으로 표기',async()=>{
  const sql=new DatabaseSync(':memory:'),env={cheonggye_market_notices:d1(sql),CGMA_MEMBERSHIP_FETCH:async()=>{throw new Error('down')}};
  const get=async()=>(await (await onRequestGet({request:new Request('https://x/api/merchants'),env})).json()).items;
  let rows=await get();const bbq=()=>rows.find(r=>r.id==='cgma-bbqcg');
  assert.deepEqual([bbq().membership,bbq().map_membership],['none','regular']);
  assert.equal(rows.filter(r=>r.map_membership).length,1);
  sql.exec("UPDATE cgma_merchants SET membership='associate' WHERE id='cgma-002'");rows=await get();
  assert.deepEqual([bbq().membership,bbq().map_membership],['none',undefined]);
  const degraded=(await (await onRequestGet({request:new Request('https://x/api/merchants'),env:{}})).json()).items.find(r=>r.id==='cgma-bbqcg');
  assert.deepEqual([degraded.membership,degraded.map_membership],['none','regular']);
});
test('2026-12-30 폐업 확인 상가는 이미 올라가 있어도 숨긴다',async()=>{
  const sql=new DatabaseSync(':memory:'),env={cheonggye_market_notices:d1(sql),CGMA_MEMBERSHIP_FETCH:async()=>{throw new Error('down')}};
  const names=async()=>(await (await onRequestGet({request:new Request('https://x/api/merchants'),env})).json()).items.map(r=>r.name);
  const before=await names();
  sql.exec("DELETE FROM cgma_data_migrations WHERE id='20261230-closed-stores-v1';INSERT INTO cgma_merchants(id,name,membership,visible) VALUES('cgma-r107','하마복사','none',1),('cgma-r144','이마트24 목포대점','none',1)");
  const after=await names();
  assert.equal(after.length,before.length);assert.ok(!after.includes('하마복사')&&!after.includes('이마트24 목포대점'));
  assert.ok(after.includes('이마트24 목포대정보센터')&&after.includes('이마트24 무안영산로드점'));
});
