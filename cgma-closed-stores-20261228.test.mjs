import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {onRequestGet} from './functions/api/merchants.js';
import {merchantDefaults} from './functions/_shared/cgma-merchant-defaults.js';
const wrap=sql=>{const st=(q,a=[])=>({bind:(...v)=>st(q,v),run:async()=>sql.prepare(q).run(...a),first:async()=>sql.prepare(q).get(...a)||null,all:async()=>({results:sql.prepare(q).all(...a)})});return {prepare:q=>st(q)}};
const list=async env=>(await (await onRequestGet({request:new Request('https://x/api/merchants'),env})).json()).items;
const names=items=>items.map(i=>i.name);
test('기존 명단에서 자담치킨만 빠지고 피자마루·BBQ 무안청계점이 한 번만 반영된다',async()=>{
  const sql=new DatabaseSync(':memory:'),env={cheonggye_market_notices:wrap(sql)};
  await list(env);
  sql.exec("DELETE FROM cgma_data_migrations WHERE id LIKE '20261228%';DELETE FROM cgma_merchants WHERE id='cgma-bbqcg';UPDATE cgma_merchants SET name='자담치킨&피자마루',industry='치킨·피자' WHERE id='cgma-002'");
  const before=Number(sql.prepare('SELECT COUNT(*) n FROM cgma_merchants').get().n),after=await list(env);
  assert.equal(after.length,before+1);assert.ok(!names(after).some(n=>/자담|요거트/.test(n)));
  assert.equal(after.find(i=>i.id==='cgma-002').name,'피자마루 목포대점');assert.equal(after.find(i=>i.id==='cgma-002').membership,'regular');
  assert.equal(names(after).filter(n=>n==='BBQ 무안청계점').length,1);
  sql.exec("UPDATE cgma_merchants SET visible=0 WHERE id='cgma-bbqcg'");
  assert.ok(!names(await list(env)).includes('BBQ 무안청계점'),'임원이 나중에 고친 값은 되돌리지 않는다');
});
test('저장소를 못 쓸 때의 대체 명단과 화면 문구도 같다',async()=>{
  const fallback=names(await list({}));assert.ok(fallback.includes('피자마루 목포대점')&&fallback.includes('BBQ 무안청계점'));
  assert.ok(!merchantDefaults.some(m=>/자담/.test(m.name)));
  for(const f of ['script.js','index.html','admin/index.html','member.html'])assert.doesNotMatch(readFileSync(new URL(f,import.meta.url),'utf8'),/자담/);
});
