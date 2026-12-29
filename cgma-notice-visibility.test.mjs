import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {onRequestGet,NOTICE_SEEDS,HIDDEN_NOTICE_KEYS} from './functions/api/notices.js';

function wrap(sqlite){
  const stmt=(sql,args=[])=>({bind:(...a)=>stmt(sql,a),
    run:async()=>{const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}}},
    first:async()=>sqlite.prepare(sql).get(...args)??null,
    all:async()=>({results:sqlite.prepare(sql).all(...args)})});
  return {prepare:sql=>stmt(sql)};
}
const list=async sqlite=>(await(await onRequestGet({env:{cheonggye_market_notices:wrap(sqlite)}})).json()).items;

test('hidden notices leave the public list but stay stored; the shorts notice is pinned once',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(`CREATE TABLE notices(id INTEGER PRIMARY KEY,title TEXT,content TEXT,category TEXT,author TEXT,pinned INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
  const items=await list(sqlite);
  assert.equal(items.length,NOTICE_SEEDS.length-HIDDEN_NOTICE_KEYS.length);
  assert.ok(!items.some(i=>/청계패스|청계잇다/.test(i.title)));
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM notices').get().n,NOTICE_SEEDS.length);
  assert.equal(items.find(i=>/쇼츠/.test(i.title)).pinned,1);
  sqlite.exec("UPDATE notices SET pinned=0 WHERE title LIKE '%쇼츠%'");
  assert.equal((await list(sqlite)).find(i=>/쇼츠/.test(i.title)).pinned,0,'an administrator can unpin it');
});

test('a hidden notice stays hidden even when its seed record has no notice id',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(`CREATE TABLE notices(id INTEGER PRIMARY KEY,title TEXT,content TEXT,category TEXT,author TEXT,pinned INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
  await list(sqlite);
  sqlite.exec('UPDATE cgma_notice_seeds SET notice_id=NULL');
  assert.ok(!(await list(sqlite)).some(i=>/청계패스|청계잇다/.test(i.title)));
});

test('a notice opens in full: in place on the list and at its own address',async()=>{
  const {readFile}=await import('node:fs/promises');
  const read=p=>readFile(new URL('./'+p,import.meta.url),'utf8');
  const [board,nav,css]=await Promise.all([read('notice-board-v2.js'),read('cgma-home-nav.js'),read('cgma-compact-ui.css')]);
  assert.match(board,/data-notice-toggle aria-expanded/);
  assert.match(css,/\.notice-card:not\(\.is-open\) p\{[^}]*line-clamp:2/);
  assert.doesNotMatch(css,/\.notice-card p\{[^}]*line-clamp/);
  assert.match(nav,/notices[^\n]*location\.pathname\)\)return activateHomeGroup\('news'/);
});

test('the published shorts notice gains the grand prize once',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(`CREATE TABLE notices(id INTEGER PRIMARY KEY,title TEXT,content TEXT,category TEXT,author TEXT,pinned INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
  await list(sqlite);
  const seed=NOTICE_SEEDS.find(s=>s.key==='shorts-contest-2026-winners');
  const old=seed.content.replace('입상작을 홈페이지에서 소개합니다.','입상작 5편을 홈페이지에서 보실 수 있습니다.').replace('· 대상: 「새로고침」 목포대 문화콘텐츠학과 학생\n','').replace('정성껏','대상 작품은 준비되는 대로 추가합니다. 정성껏');
  assert.notEqual(old,seed.content);
  sqlite.prepare('UPDATE notices SET content=? WHERE title=?').run(old,seed.title);
  sqlite.exec("DELETE FROM cgma_notice_seeds WHERE key LIKE '%:grand-%'");
  assert.equal((await list(sqlite)).find(i=>i.title===seed.title).content,seed.content);
  assert.equal((await list(sqlite)).find(i=>i.title===seed.title).content,seed.content);
});
