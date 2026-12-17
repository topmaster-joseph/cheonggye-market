import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {reconcileMemberSplit,correctedFallback,PIZZA,BBQ,ECO} from './functions/_shared/cgma-member-split.js';
function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec("CREATE TABLE cgma_merchants(id TEXT PRIMARY KEY,name TEXT,address TEXT,membership TEXT,visible INTEGER DEFAULT 1,category TEXT DEFAULT 'food',industry TEXT DEFAULT '치킨',phone TEXT DEFAULT '',sort_order INTEGER DEFAULT 100,source TEXT DEFAULT 'admin',updated_at TEXT); CREATE TABLE cgma_data_migrations(id TEXT PRIMARY KEY);");
 const ins=sql.prepare('INSERT INTO cgma_merchants(id,name,address,membership,phone) VALUES(?,?,?,?,?)');
 ins.run(PIZZA,'자담치킨&피자마루','승달산길 37-1','regular','preserve');
 ins.run(ECO,'에코디비즈','백련동1길 17-4','regular','preserve');
 ins.run('cgma-051','BBQ치킨','승달산길 51','associate','untouched');
 const db={prepare(q){return {bind(...a){return {first:async()=>sql.prepare(q).get(...a),all:async()=>({results:sql.prepare(q).all(...a)}),execute:()=>sql.prepare(q).run(...a)}}}},async batch(stmts){sql.exec('BEGIN');try{stmts.forEach(s=>s.execute());sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}};
 return {sql,db};
}
test('exact split and demotion, existing QR and unrelated record retained, replay safe',async()=>{
 const {sql,db}=fixture();assert.equal(await reconcileMemberSplit(db),'applied');
 const get=id=>sql.prepare('SELECT * FROM cgma_merchants WHERE id=?').get(id);
 assert.equal(get(PIZZA).name,'피자마루 목포대점');assert.equal(get(PIZZA).phone,'preserve');
 assert.equal(get(BBQ).name,'비비큐 무안청계점');assert.equal(get(BBQ).membership,'regular');assert.equal(get(BBQ).phone,'');
 assert.equal(get(ECO).membership,'associate');assert.equal(get('cgma-051').phone,'untouched');assert.equal(get('cgma-051').membership,'associate');
 sql.prepare('UPDATE cgma_merchants SET name=? WHERE id=?').run('후속 정정',PIZZA);
 assert.equal(await reconcileMemberSplit(db),'already-applied');assert.equal(get(PIZZA).name,'후속 정정');
});
test('conflicting identity changes nothing',async()=>{
 const {sql,db}=fixture();sql.prepare('UPDATE cgma_merchants SET address=? WHERE id=?').run('다른 주소',PIZZA);
 assert.equal(await reconcileMemberSplit(db),'identity-conflict');assert.equal(sql.prepare('SELECT count(*) n FROM cgma_data_migrations').get().n,0);assert.equal(sql.prepare('SELECT count(*) n FROM cgma_merchants').get().n,3);
});
test('fallback removes obsolete combined name and has distinct identities',()=>{
 const rows=correctedFallback([{id:PIZZA,name:'자담치킨&피자마루',address:'승달산길 37-1',membership:'regular',sort_order:20}]);
 assert.equal(rows.length,2);assert.equal(rows[0].name,'피자마루 목포대점');assert.equal(rows[1].id,BBQ);
});
