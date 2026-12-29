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

const {selectNews,onRequestGet,cleanTitle,isNews}=await import('./functions/api/news.js');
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

test('구글 뉴스가 거절하면 재시도하고, 저장본이 있으면 바로 보여 준다',async()=>{
  const {DatabaseSync}=await import('node:sqlite');const sql=new DatabaseSync(':memory:');
  const db={prepare(q){let a=[];const api={bind(...v){a=v;return api},run:async()=>sql.prepare(q).run(...a),first:async()=>sql.prepare(q).get(...a)??null};return api}};
  const real=globalThis.fetch;let mode='flaky',calls=0;
  const day=new Date(Date.now()-864e5).toUTCString();
  globalThis.fetch=async u=>{calls++;assert.match(decodeURIComponent(String(u)),/when:1y/);return mode==='down'||(mode==='flaky'&&calls===1)?new Response('',{status:503}):new Response('<rss><item><title>새로운 공고 안내 - 무안군</title><link>https://a.kr</link><pubDate>'+day+'</pubDate></item></rss>')};
  const get=async(env={cheonggye_market_notices:db})=>{calls=0;const jobs=[];const d=await(await onRequestGet({request:new Request('https://cgma.or.kr/api/news?type=local'),env,waitUntil:p=>jobs.push(p)})).json();await Promise.all(jobs);return d};
  try{
    let d=await get();assert.equal(calls,2);assert.equal(d.items[0].title,'새로운 공고 안내');
    d=await get();assert.equal(calls,0,'15분 안에는 저장본만 쓴다');
    sql.exec("UPDATE cgma_news_cache SET updated_at='2026-01-01T00:00:00Z'");mode='down';
    d=await get();assert.equal(d.stale,true);assert.equal(d.items[0].title,'새로운 공고 안내');
    d=await get({});assert.equal(d.fallback,true);assert.equal(d.reason,'upstream_503');
  }finally{globalThis.fetch=real}
});
test('메뉴 이름뿐인 줄은 빼고 꼬리표를 뗀다',()=>{
  assert.equal(cleanTitle('2027년도 중소기업 정책자금 융자계획 공고(상세화면) - 사업공고 - 알림소식'),'2027년도 중소기업 정책자금 융자계획 공고');
  assert.equal(cleanTitle('보도자료 - 알림소식 - 경남지방중소벤처기업청'),'');assert.equal(cleanTitle('보도자료'),'');
  assert.equal(cleanTitle('무안군 공공하수처리시설 수질현황 안내(2026. 12. 07. ~ 12. 13)'),'무안군 공공하수처리시설 수질현황 안내(2026. 12. 07. ~ 12. 13)');
});
test('쇼츠공모전 입상작 공지가 한 번 등록된다',async()=>{
  const {NOTICE_SEEDS}=await import('./functions/api/notices.js');
  const seed=NOTICE_SEEDS.find(s=>s.key==='shorts-contest-2026-winners');
  assert.ok(seed);assert.match(seed.content,/https:\/\/cgma\.or\.kr\/programs\/shorts-2026\//);
  assert.equal(new Set(NOTICE_SEEDS.map(s=>s.key)).size,NOTICE_SEEDS.length);
});

test('기관 메뉴 페이지는 빼고 공고·행사 글만 남긴다',()=>{
  for(const t of ['전라남도 동부지역본부 - 청사 배치도 |','전라남도 동부지역본부 - 일자리 및 투자시책 |','개 인 연 구 보 고 서','K2WebWizard','전체 목차 - 전라남도 법무행정서비스','불법 브로커 신고 정의 및 유형'])assert.equal(isNews(t),false,t);
  for(const t of ['2026년 무안군 민생안정지원금 지급 공고',"무안군, 청계면 도시재생 '누구나 두:드림 축제' 개최",'「2026년 혁신 소상공인 AI 활용지원 사업」 참여 소상공인 모집 공고','2027년도 중소기업 정책자금 융자계획 공고'])assert.equal(isNews(t),true,t);
  assert.equal(cleanTitle('「2026년_소상공인_고용보험료_지원사업」공고.hwpx'),'「2026년 소상공인 고용보험료 지원사업」공고');
});

test('구글 중계 링크는 검색 링크로 바꾸고 원문 링크는 그대로 둔다',()=>{
  const [a,b]=selectNews([n('청년 창업 교육 모집','무안군','2026-05-02','https://news.google.com/rss/articles/X?oc=5'),n('시니어 창업 교육','무안군','2026-05-01','https://muan.go.kr/1')],now);
  assert.equal(a.url,'https://search.naver.com/search.naver?query='+encodeURIComponent('청년 창업 교육 모집 무안군'));assert.equal(b.url,'https://muan.go.kr/1');
});
