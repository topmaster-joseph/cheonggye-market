// 2026-12-30 회장 지시: 첫 화면 메인 이미지 아래에 공지사항(공유)과 일정표, 날짜를 누르면 바로 아래에 내용.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

const edits={};
globalThis.HTMLRewriter=class{
  on(selector,handler){
    // Same rule as the Workers runtime: these names must be callbacks (2026-12-30 /notices 500).
    for(const name of ['element','text','comments'])if(handler[name]!==undefined&&typeof handler[name]!=='function')throw new TypeError(name+' must be a function');
    edits[selector]=handler;return this;
  }
  transform(response){return response}
};
const {onRequest}=await import('./functions/_middleware.js');
const {NOTICE_SEEDS,HIDDEN_NOTICE_KEYS}=await import('./functions/api/notices.js');
const read=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8');

test('main image, then notices, then calendar on the first screen',()=>{
  const html=read('index.html'),css=read('cgma-compact-ui.css');
  const at=['cgma-photo-hero"','id="homeNoticeList"','id="cgmaHomeCalendar"','id="cgmaProgramsStrip"'].map(x=>html.indexOf(x));
  assert.ok(at.every(x=>x>0));
  assert.deepEqual(at,[...at].sort((a,b)=>a-b));
  assert.match(css,/\.hero\.cgma-photo-hero\{grid-column:1\/-1/);
});

test('every notice has a share button; the day content opens right below the days',()=>{
  const board=read('notice-board-v2.js'),calendar=read('schedule-board.js');
  assert.equal((board.match(/\$\{shareButton\(item\)\}/g)||[]).length,2,'home and full list');
  assert.match(board,/navigator\.share\(/);
  assert.match(board,/navigator\.clipboard\.writeText/);
  const grid=calendar.indexOf('root.append(heading,grid);'),results=calendar.indexOf('root.append(results)'),legend=calendar.indexOf('root.append(legend)');
  assert.ok(grid>0&&grid<results&&results<legend);
});

test('a shared notice link previews that notice; hidden notices never leak',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE notices(id INTEGER PRIMARY KEY,title TEXT,content TEXT);CREATE TABLE cgma_notice_seeds(key TEXT PRIMARY KEY,notice_id INTEGER)');
  const add=sqlite.prepare('INSERT INTO notices VALUES(?,?,?)');
  add.run(1,'정기총회 <안내>','첫 줄\n둘째 줄');
  add.run(2,NOTICE_SEEDS.find(s=>s.key===HIDDEN_NOTICE_KEYS[0]).title,'숨김');
  const stmt=(sql,args=[])=>({bind:(...a)=>stmt(sql,a),first:async()=>sqlite.prepare(sql).get(...args)??null,all:async()=>({results:sqlite.prepare(sql).all(...args)})});
  const visit=async(path,db={prepare:sql=>stmt(sql)})=>{
    for(const key of Object.keys(edits))delete edits[key];
    const page=()=>new Response('<html></html>',{headers:{'content-type':'text/html'}});
    const res=await onRequest({request:new Request('https://cgma.or.kr'+path),env:{cheonggye_market_notices:db,ASSETS:{fetch:async()=>page()}},next:async()=>page()});
    assert.equal(res.status,200);
    return edits;
  };
  const seen=await visit('/notices/1');
  assert.equal(seen['meta[property="og:title"]'].content,'정기총회 <안내>');
  assert.equal(seen['meta[property="og:description"]'].content,'첫 줄 둘째 줄');
  assert.equal(seen['meta[property="og:url"]'].content,'https://cgma.or.kr/notices/1');
  for(const path of ['/notices/2','/notices/999','/'])assert.equal((await visit(path))['meta[property="og:title"]'],undefined,path);
  assert.equal((await visit('/notices/1',{prepare(){throw new Error('down')}}))['meta[property="og:title"]'],undefined,'storage failure keeps the page');
});
