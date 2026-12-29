import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync('script.js','utf8'),css=readFileSync('cgma-compact-ui.css','utf8');
test('상권소식은 최신순 줄 목록이고 줄 전체가 출처 링크다',()=>{
  assert.match(js,/<a class="auto-news-card" href="\$\{escapeHtml\(item\.url\)\}"/);
  assert.match(js,/sort\(\(a,b\)=>stamp\(b\)-stamp\(a\)\)/);
  assert.doesNotMatch(js,/출처에서 공고 확인/);
  assert.match(css,/#news \.auto-news-card\{display:grid[^}]*min-height:52px/);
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
