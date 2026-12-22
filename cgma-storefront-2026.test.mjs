// 2026-12-23 회장 지시: 목대 후문 상점간판·입면개선 사업 완료 공지 · 공개 결과 페이지 · 공개 자료실 삭제.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { NOTICE_SEEDS, applyNoticeSeeds } from './functions/api/notices.js';
const read=p=>readFileSync(new URL('./'+p,import.meta.url),'utf8');

test('public homepage no longer lists the archive; notices take its menu place',()=>{
  const home=read('index.html');
  assert.doesNotMatch(home,/id="resources"/);
  assert.doesNotMatch(home,/resources\.(js|css)\?/);
  assert.match(home,/<a href="#news" data-home-section="news">공지·소식<\/a>/);
  assert.equal((home.match(/data-home-section="news">/g)||[]).length,2,'header tab + quick link only');
  for(const p of ['member/index.html','programs/index.html','resource/index.html','mascot/index.html','member.html'])assert.doesNotMatch(read(p),/#resources/,p);
  assert.match(read('resource-detail.js'),/setHref\('resourceBack','\/my\/\?tab=my-library'\)/);
});

test('project result page shows all 14 stores with local images and the source',()=>{
  const page=read('projects/dorim-storefront-2026/index.html');
  assert.match(page,/<link rel="canonical" href="https:\/\/cgma\.or\.kr\/projects\/dorim-storefront-2026\/">/);
  const stores=['만남게임랜드','아트랜드','토스트굽는사람들','일오삼','커피에빠지다','동경야시장','1ST퍼스트','고깃집','다마당구클럽','순이네밥상','풀코스','대패세끼','목대부리또','대림식당'];
  for(const s of stores)assert.ok(page.includes(s),s);
  const imgs=[...page.matchAll(/src="(img\/[a-z0-9-]+\.webp)"/g)].map(m=>m[1]);
  assert.equal(imgs.length,13);
  for(const src of imgs){assert.ok(statSync(new URL('./projects/dorim-storefront-2026/'+src,import.meta.url)).size<200_000,src);assert.ok(page.includes(`id="${src.slice(4,-5)}"`),src)}
  for(const m of page.matchAll(/href="#([a-z0-9-]+)"/g))assert.ok(page.includes(`id="${m[1]}"`),m[1]);
  assert.match(page,/국립목포대학교/);
  assert.match(page,/\.\.\/\.\.\/my\/\?tab=my-library/);
  assert.doesNotMatch(page,/final-report-web\.pdf/,'the full report is linked from the member library, not the public page');
  assert.ok(statSync(new URL('./projects/dorim-storefront-2026/final-report-web.pdf',import.meta.url)).size<5_000_000);
});

function fakeDb(){
  const seeds=new Map(),notices=[];
  const db={prepare(sql){const st={args:[],bind(...a){st.args=a;return st},
    async run(){
      if(sql.startsWith('CREATE TABLE'))return {meta:{changes:0}};
      if(sql.startsWith('INSERT OR IGNORE INTO cgma_notice_seeds')){if(seeds.has(st.args[0]))return {meta:{changes:0}};seeds.set(st.args[0],null);return {meta:{changes:1}}}
      if(sql.startsWith('INSERT INTO notices')){notices.push(st.args);return {meta:{changes:1,last_row_id:notices.length}}}
      if(sql.startsWith('UPDATE cgma_notice_seeds')){seeds.set(st.args[1],st.args[0]);return {meta:{changes:1}}}
      throw new Error('unexpected '+sql)},
    async first(){return seeds.has(st.args[0])?{key:st.args[0]}:null}};return st}};
  return {db,seeds,notices};
}
test('completion notice is pinned, links the result page, and is seeded exactly once',async()=>{
  const seed=NOTICE_SEEDS.find(s=>s.key==='dorim-storefront-2026-complete');
  assert.ok(seed);assert.equal(seed.pinned,1);assert.ok(seed.title.length<=120);assert.ok(seed.content.length<=4000);
  assert.match(seed.content,/https:\/\/cgma\.or\.kr\/projects\/dorim-storefront-2026\//);
  const {db,seeds,notices}=fakeDb();
  await applyNoticeSeeds(db,[{...seed,key:'t1'}]);
  await applyNoticeSeeds(db,[{...seed,key:'t1'}]);
  assert.equal(notices.length,1);assert.equal(seeds.get('t1'),1);
  // A deleted notice does not come back: the seed key stays recorded.
  const again=fakeDb();again.seeds.set('t2',5);await applyNoticeSeeds(again.db,[{...seed,key:'t2'}]);assert.equal(again.notices.length,0);
});

test('notice board links only association and EKODI addresses after escaping',()=>{
  const js=read('notice-board-v2.js');
  assert.match(js,/linkify\(esc\(item\.content\)\)/);
  assert.match(js,/https:\\\/\\\/\(\?:cgma\\\.or\\\.kr\|ekodi\\\.kr\)/);
});
