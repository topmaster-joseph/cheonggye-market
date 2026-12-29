const feeds={
 support:'(site:mss.go.kr OR site:semas.or.kr OR site:sbiz24.kr OR site:jeonnam.go.kr OR site:muan.go.kr) (소상공인 지원사업 OR 공고 OR 모집)',
 finance:'(site:sbiz24.kr OR site:semas.or.kr OR site:kosmes.or.kr OR site:jeonnam.go.kr) (소상공인 정책자금 OR 대출 OR 보증 OR 융자)',
 education:'(site:semas.or.kr OR site:sbiz24.kr OR site:mokpo.ac.kr OR site:muan.go.kr) (소상공인 교육 OR 컨설팅 OR 특강 OR 모집)',
 sales:'(site:sbiz24.kr OR site:semas.or.kr OR site:jeonnam.go.kr OR site:muan.go.kr) (판로 OR 마케팅 OR 온라인판매 OR 입점 OR 박람회)',
 event:'(site:muan.go.kr OR site:jeonnam.go.kr OR site:youtube.com/@cgma4989) (상권 행사 OR 이벤트 OR 축제 OR 라이브)',
 local:'(site:muan.go.kr OR site:jeonnam.go.kr) (무안군 행사 OR 청계면 행사 OR 모집 OR 지역축제)',
 university:'site:mokpo.ac.kr (행사 OR 공지 OR 모집 OR 축제 OR 특강 OR 창업)',
 safety:'(site:muan.go.kr OR site:safetyreport.go.kr OR site:me.go.kr) (안전 OR 환경 OR 쓰레기 OR 주차 OR 재난 OR 위생)'
};
const decode=(s='')=>s.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const text=(xml,tag)=>decode(xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`,'i'))?.[1]||'').replace(/<[^>]+>/g,'').trim();
function parse(xml){return[...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map(m=>{const raw=text(m[1],'title'),cut=raw.lastIndexOf(' - ');return{title:cut>0?raw.slice(0,cut):raw,source:cut>0?raw.slice(cut+3):text(m[1],'source')||'공식기관',url:text(m[1],'link'),publishedAt:text(m[1],'pubDate')}}).filter(x=>x.title&&x.url)}
const fallback={
 support:[{title:'소상공인 지원사업 통합공고 확인',source:'소상공인24',url:'https://www.sbiz24.kr/',publishedAt:''},{title:'중소벤처기업부 소상공인 공고 확인',source:'중소벤처기업부',url:'https://www.mss.go.kr/',publishedAt:''}],
 finance:[{title:'소상공인 정책자금 안내 확인',source:'소상공인시장진흥공단',url:'https://www.semas.or.kr/',publishedAt:''},{title:'소상공인24 금융지원 확인',source:'소상공인24',url:'https://www.sbiz24.kr/',publishedAt:''}],
 education:[{title:'소상공인 교육·컨설팅 모집 확인',source:'소상공인24',url:'https://www.sbiz24.kr/',publishedAt:''},{title:'소상공인시장진흥공단 교육 안내',source:'소상공인시장진흥공단',url:'https://www.semas.or.kr/',publishedAt:''}],
 sales:[{title:'소상공인 판로·마케팅 지원 확인',source:'소상공인24',url:'https://www.sbiz24.kr/',publishedAt:''},{title:'전라남도 판로지원 공고 확인',source:'전라남도',url:'https://www.jeonnam.go.kr/',publishedAt:''}],
 event:[{title:'무안군 상권 행사·축제 확인',source:'무안군',url:'https://www.muan.go.kr/',publishedAt:''},{title:'청계면상인회 공식 영상·라이브 확인',source:'청계면상인회 유튜브',url:'https://www.youtube.com/@cgma4989',publishedAt:''}],
 local:[{title:'무안군 최신 행사·모집 확인',source:'무안군',url:'https://www.muan.go.kr/',publishedAt:''},{title:'전라남도 지역행사 확인',source:'전라남도',url:'https://www.jeonnam.go.kr/',publishedAt:''}],
 university:[{title:'국립목포대학교 최신 공지 확인',source:'국립목포대학교',url:'https://www.mokpo.ac.kr/www/308/subview.do',publishedAt:''},{title:'국립목포대학교 행사·창업소식 확인',source:'국립목포대학교',url:'https://www.mokpo.ac.kr/',publishedAt:''}],
 safety:[{title:'무안군 안전·환경 공지 확인',source:'무안군',url:'https://www.muan.go.kr/',publishedAt:''},{title:'안전신문고 안내 확인',source:'안전신문고',url:'https://www.safetyreport.go.kr/',publishedAt:''}]
};
// CGMA-NEWS-COMPACT-002: 1년 지난 소식은 숨기고, 같은 공고는 최신 것 하나만 남긴 뒤 12건을 고른다.
const YEAR=365*864e5,stamp=item=>Date.parse(item.publishedAt||'')||0;
const key=(s='')=>s.normalize('NFKC').toLowerCase().split(/\s[|｜]\s/)[0].replace(/[^\p{L}\p{N}]/gu,'');
const same=(a,b)=>{if(a.url&&a.url===b.url)return true;const x=key(a.title),y=key(b.title);if(x===y)return true;
 return key(a.source)===key(b.source)&&Math.min(x.length,y.length)>=8&&(x.startsWith(y)||y.startsWith(x))};
// 기관 홈페이지의 메뉴 꼬리표(「(상세화면) - 사업공고 - 알림소식」)를 떼고, 메뉴 이름뿐인 줄은 버린다.
const MENU=/^(보도자료|공지사항|공지|사업공고|알림소식|고시공고|새소식|알림마당|소식|채용공고|서비스 선택|메인|홈|home)$/i;
export function cleanTitle(title=''){const parts=title.replace(/\.(hwpx?|pdf)$/i,'').replaceAll('_',' ').replace(/^[\s-]+/,'').split('(상세화면)')[0].split(/\s(?:-|\||｜|>)\s/).map(x=>x.trim()).filter(Boolean);
 while(parts.length>1&&MENU.test(parts.at(-1)))parts.pop();
 return !parts.length||MENU.test(parts[0])?'':parts.join(' - ')}
// 검색에 섞이는 기관 메뉴·일반 안내 페이지는 빼고, 공고·모집·행사 성격의 글만 남긴다.
const NEWSY=/공고|모집|안내|지원|행사|축제|개최|교육|특강|신청|접수|공모|할인|운영|추진|개시|시행|지급|실시|수상|선정|무료|박람회|설명회|융자|대출|채용|점검|단속|캠페인/;
const PAGE=/[|｜]\s*$|배치도|(직원|부서|청사)\s?안내|목차|기획서|보고서$|정의 및 유형|나요\?$|현황$|사용 불가 카드/;
export const isNews=title=>NEWSY.test(title)&&!PAGE.test(title);
// 구글 중계 링크는 방문자에게 'We're sorry' 화면으로 막힌다. 제목과 기관명 검색으로 바꿔 원문을 찾게 한다.
const readerLink=i=>/^https?:\/\/news\.google\.com\//i.test(i.url||'')?'https://search.naver.com/search.naver?query='+encodeURIComponent((i.title.slice(0,80)+' '+(i.source||'')).trim()):i.url;
export function selectNews(list,now=Date.now(),limit=12){const out=[];
 for(const item of list.map(i=>({...i,title:cleanTitle(i.title)})).filter(i=>key(i.title).length>=5&&isNews(i.title)).filter(i=>i.title&&stamp(i)>=now-YEAR).sort((a,b)=>stamp(b)-stamp(a))){if(!out.some(kept=>same(kept,item)))out.push(item);if(out.length===limit)break}
 return out.map(i=>({...i,url:readerLink(i)}))}
// 구글 뉴스가 일시적으로 거절하면 한 번 더 시도하고, 그래도 안 되면 마지막으로 성공한 목록을 보여 준다.
async function fetchFeed(type){
 const rss=`https://news.google.com/rss/search?q=${encodeURIComponent(feeds[type]+' when:1y')}&hl=ko&gl=KR&ceid=KR:ko`;
 let reason='';
 for(let attempt=0;attempt<2;attempt++){
  try{const response=await fetch(rss,{headers:{'User-Agent':'Mozilla/5.0 (compatible; CGMA-News/1.0; +https://cgma.or.kr)',Accept:'application/rss+xml'},signal:AbortSignal.timeout(attempt?8000:18000),cf:{cacheTtlByStatus:{'200-299':900,'300-599':0},cacheEverything:true}});
   if(!response.ok){reason='upstream_'+response.status;continue}
   const all=parse(await response.text()),items=selectNews(all);if(items.length)return{items};reason=all.length?'none_within_year':'empty_feed';break;
  }catch(error){reason=error?.name==='TimeoutError'?'upstream_timeout':'upstream_error'}
 }
 return{items:[],reason};
}
// 마지막으로 성공한 목록은 상인회 D1에 둔다. 저장본이 있으면 기다리지 않고 바로 보여 주고, 15분이 지났으면 뒤에서 갱신한다.
const FRESH=15*6e4,ready=new WeakSet();
async function openStore(db){if(!db)return null;if(!ready.has(db)){await db.prepare('CREATE TABLE IF NOT EXISTS cgma_news_cache(type TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL)').run();ready.add(db)}return db}
async function readSaved(db,type){const row=await db?.prepare('SELECT payload,updated_at FROM cgma_news_cache WHERE type=?').bind(type).first();if(!row)return null;const items=selectNews(JSON.parse(row.payload));return items.length?{items,updatedAt:row.updated_at}:null}
const CACHE={'Cache-Control':'public, max-age=60, s-maxage=120'};
export async function onRequestGet({request,env,waitUntil}){
 const type=new URL(request.url).searchParams.get('type')||'support';
 if(!Object.hasOwn(feeds,type))return Response.json({error:'invalid news type'},{status:400});
 const db=await openStore(env?.cheonggye_market_notices).catch(()=>null),saved=await readSaved(db,type).catch(()=>null);
 if(saved&&Date.now()-Date.parse(saved.updatedAt)<FRESH)return Response.json({type,...saved},{headers:CACHE});
 const updatedAt=new Date().toISOString();
 const job=fetchFeed(type).then(async result=>{if(db&&result.items.length)await db.prepare('INSERT INTO cgma_news_cache(type,payload,updated_at) VALUES(?,?,?) ON CONFLICT(type) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').bind(type,JSON.stringify(result.items),updatedAt).run().catch(()=>{});return result});
 if(waitUntil)waitUntil(job);
 if(saved)return Response.json({type,...saved,stale:true},{headers:CACHE});
 let timer;const {items,reason}=await Promise.race([job,new Promise(done=>{timer=setTimeout(()=>done({items:[],reason:'upstream_slow'}),9000)})]);clearTimeout(timer);
 if(items.length)return Response.json({type,updatedAt,items},{headers:CACHE});
 return Response.json({type,updatedAt,fallback:true,reason,items:fallback[type]},{headers:{'Cache-Control':'public, max-age=20, s-maxage=20'}});
}
