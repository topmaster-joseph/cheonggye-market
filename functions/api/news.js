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
export function selectNews(list,now=Date.now(),limit=12){const out=[];
 for(const item of list.filter(i=>i.title&&stamp(i)>=now-YEAR).sort((a,b)=>stamp(b)-stamp(a))){if(!out.some(kept=>same(kept,item)))out.push(item);if(out.length===limit)break}
 return out}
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
const lastGoodKey=type=>new Request('https://cgma.or.kr/__news-last-good/'+type);
export async function onRequestGet({request,waitUntil}){
 const type=new URL(request.url).searchParams.get('type')||'support';
 if(!Object.hasOwn(feeds,type))return Response.json({error:'invalid news type'},{status:400});
 // 방문자는 최대 7초만 기다린다. 늦게 온 응답은 뒤에서 저장해 다음 방문에 쓴다.
 const store=globalThis.caches?.default,updatedAt=new Date().toISOString();
 const save=async result=>{if(store&&result.items.length)await store.put(lastGoodKey(type),Response.json({items:result.items,updatedAt},{headers:{'Cache-Control':'public, max-age=604800'}})).catch(()=>{});return result};
 const job=fetchFeed(type).then(save);let timer;
 const {items,reason}=await Promise.race([job,new Promise(done=>{timer=setTimeout(()=>done({items:[],reason:'upstream_slow'}),7000)})]);clearTimeout(timer);
 if(waitUntil)waitUntil(job);
 if(items.length){
  return Response.json({type,updatedAt,items},{headers:{'Cache-Control':'public, max-age=300, s-maxage=900'}});
 }
 const saved=await store?.match(lastGoodKey(type)).then(r=>r?.json()).catch(()=>null);
 if(saved?.items?.length)return Response.json({type,updatedAt:saved.updatedAt,stale:true,reason,items:selectNews(saved.items)},{headers:{'Cache-Control':'public, max-age=60, s-maxage=120'}});
 return Response.json({type,updatedAt,fallback:true,reason,items:fallback[type]},{headers:{'Cache-Control':'public, max-age=30, s-maxage=60'}});
}
