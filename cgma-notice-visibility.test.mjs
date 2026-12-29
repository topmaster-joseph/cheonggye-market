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
