import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync('script.js','utf8'),home=readFileSync('index.html','utf8');
// 2026-12-29 회장 지시: 소식 분류 탭은 청계잇다(ekodi.kr/cgconnect)로 옮기고 상인회에는 공지사항만 둔다.
// /api/news 는 청계잇다 지역소식과 상인회 소식지가 읽는 자료라 그대로 둔다.
test('상인회 홈에는 공지사항만 있고 소식 분류 탭은 없다',()=>{
  assert.match(home,/id="associationNoticeList"/);
  assert.doesNotMatch(home,/data-news|newsFeed|news-contribute|실시간 상권소식|공지·소식/);
  assert.doesNotMatch(js,/loadNews|newsFeed|\/api\/news/);
});

const {selectNews,onRequestGet}=await import('./functions/api/news.js');
const now=Date.parse('2026-12-29T00:00:00Z'),n=(title,source,publishedAt,url=title+publishedAt)=>({title,source,publishedAt,url});
test('1년 지난 소식과 중복 공고는 빠지고 최신 것만 남는다',()=>{
  const out=selectNews([
    n('서비스 선택 | 소상공인24','소상공인24','2022-12-20'),
    n('소상공인 경영안정 바우처','소상공인 경영안정 바우처','2026-01-12'),
    n('소상공인 경영안정 바우처 지원사업 시행 수정 공고','소상공인 경영안정 바우처','2026-01-28'),
    n('[공고] 희망리턴패키지 모집','중소벤처기업부','2026-02-01'),n('공고 희망리턴패키지 모집','무안군','2026-02-03'),
    n('청년 창업 교육','무안군','2026-05-01'),n('시니어 창업 교육','무안군','2026-05-02')],now);
  assert.deepEqual(out.map(i=>i.title),['시니어 창업 교육','청년 창업 교육','공고 희망리턴패키지 모집','소상공인 경영안정 바우처 지원사업 시행 수정 공고']);
});
test('최대 12건이고, 남는 소식이 없으면 공식기관 안내로 대신한다',async()=>{
  assert.equal(selectNews(Array.from({length:30},(_,i)=>n('서로 다른 '+i+'번 공고','무안군','2026-06-01')),now).length,12);
  const real=globalThis.fetch;globalThis.fetch=async()=>new Response('<rss><item><title>옛 공고 - 무안군</title><link>https://a.kr</link><pubDate>Tue, 20 Dec 2022 00:00:00 GMT</pubDate></item></rss>');
  try{const d=await(await onRequestGet({request:new Request('https://cgma.or.kr/api/news?type=support')})).json();assert.equal(d.fallback,true);assert.ok(d.items.length)}finally{globalThis.fetch=real}
});

test('구글 뉴스가 거절하면 재시도하고, 계속 실패하면 마지막 성공 목록을 쓴다',async()=>{
  const real=globalThis.fetch,realCaches=globalThis.caches,m=new Map();let mode='ok',calls=0;
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:{put:async(k,v)=>{m.set(k.url,v)},match:async k=>m.get(k.url)?.clone()}}});
  const day=new Date(Date.now()-864e5).toUTCString();
  globalThis.fetch=async u=>{calls++;assert.match(decodeURIComponent(String(u)),/when:1y/);return mode==='down'||(mode==='flaky'&&calls===1)?new Response('',{status:503}):new Response('<rss><item><title>새 공고 - 무안군</title><link>https://a.kr</link><pubDate>'+day+'</pubDate></item></rss>')};
  const get=async()=>{calls=0;return(await onRequestGet({request:new Request('https://cgma.or.kr/api/news?type=local')})).json()};
  try{
    mode='flaky';let d=await get();assert.equal(calls,2);assert.equal(d.items[0].title,'새 공고');
    mode='down';d=await get();assert.equal(d.stale,true);assert.equal(d.reason,'upstream_503');assert.equal(d.items[0].title,'새 공고');
    m.clear();d=await get();assert.equal(d.fallback,true);
  }finally{globalThis.fetch=real;Object.defineProperty(globalThis,'caches',{configurable:true,value:realCaches})}
});
test('쇼츠공모전 입상작 공지가 한 번 등록된다',async()=>{
  const {NOTICE_SEEDS}=await import('./functions/api/notices.js');
  const seed=NOTICE_SEEDS.find(s=>s.key==='shorts-contest-2026-winners');
  assert.ok(seed);assert.match(seed.content,/https:\/\/cgma\.or\.kr\/programs\/shorts-2026\//);
  assert.equal(new Set(NOTICE_SEEDS.map(s=>s.key)).size,NOTICE_SEEDS.length);
});
