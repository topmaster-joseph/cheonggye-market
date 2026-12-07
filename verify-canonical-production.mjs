const BASE='https://ekodi.kr';
const EVIDENCE_ROUTE='cgma-root-gateway';
const EVIDENCE_UPSTREAM='cheonggye-market-pages';
let failures=0;

function report(ok,label,detail=''){
  if(!ok)failures++;
  console.log(`${ok?'PASS':'FAIL'} ${label}${detail?` ${detail}`:''}`);
  // Surface failures as annotations so they are visible without downloading logs.
  if(!ok&&process.env.GITHUB_ACTIONS)console.log(`::error title=CGMA canonical::${label}${detail?` ${detail}`:''}`.replace(/\r?\n/g,' '));
}

async function fetchText(path,{marker='',finalPath='',expectedRoute=EVIDENCE_ROUTE,expectedUpstream=EVIDENCE_UPSTREAM}={}){
  try{
    const response=await fetch(`${BASE}${path}${path.includes('?')?'&':'?'}proof=${Date.now()}`,{redirect:'follow',cache:'no-store'});
    const text=await response.text();
    const route=response.headers.get('x-ekodi-route')||'';
    const upstream=response.headers.get('x-ekodi-cgma-upstream')||'';
    const actualPath=new URL(response.url).pathname;
    const ok=response.status===200&&route===expectedRoute&&(!expectedUpstream||upstream===expectedUpstream)&&(!marker||text.includes(marker))&&(!finalPath||actualPath===finalPath);
    report(ok,path,`status=${response.status} final=${actualPath} route=${route}`);
    return {response,text,actualPath,ok};
  }catch(error){
    report(false,path,`error=${error.message}`);
    return {response:null,text:'',actualPath:'',ok:false};
  }
}

const root=await fetchText('/cgma',{marker:'청계면상인회 | 오늘도 청계에서 만나요',finalPath:'/cgma/'});
report(root.text.includes('<link rel="canonical" href="https://cgma.or.kr/">')&&(root.text.match(/rel="canonical"/g)||[]).length===1,'root canonical link → cgma.or.kr');
report(!root.text.includes('cgma.ekodi.kr'),'root old public domain absent');
report(root.text.includes('id="marketMap"')&&root.text.includes('id="mapDirectory"')&&root.text.includes('id="resourceSearch"')&&(root.text.match(/id="resources"/g)||[]).length===1,'map/archive readability layout');

const cssHref=root.text.match(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']*styles\.css[^"']*)["']/i)?.[1]||'';
const scriptSrc=root.text.match(/<script[^>]+src=["']([^"']*site-path\.js[^"']*)["']/i)?.[1]||'';
const redesignHref=root.text.match(/<link[^>]+href=["']([^"']*cgma-sections\.css[^"']*)["']/i)?.[1]||'';
if(root.response&&cssHref){
  const cssUrl=new URL(cssHref,root.response.url),css=await fetch(cssUrl,{cache:'no-store'});
  report(css.status===200&&css.headers.get('x-ekodi-route')===EVIDENCE_ROUTE&&String(css.headers.get('content-type')||'').includes('text/css'),'root stylesheet resolution',`url=${cssUrl.pathname} status=${css.status}`);
}else report(false,'root stylesheet resolution','missing href');
if(root.response&&scriptSrc){
  const jsUrl=new URL(scriptSrc,root.response.url),js=await fetch(jsUrl,{cache:'no-store'}),body=await js.text();
  report(js.status===200&&js.headers.get('x-ekodi-route')===EVIDENCE_ROUTE&&body.includes("prefix='/cgma'"),'root site-path resolution',`url=${jsUrl.pathname} status=${js.status}`);
}else report(false,'root site-path resolution','missing src');
if(root.response&&redesignHref){const url=new URL(redesignHref,root.response.url),css=await fetch(url,{cache:'no-store'}),body=await css.text();report(css.status===200&&css.headers.get('x-ekodi-route')===EVIDENCE_ROUTE&&body.includes('CGMA map + archive readability redesign'),'map/archive stylesheet',`url=${url.pathname} status=${css.status}`);}else report(false,'map/archive stylesheet','missing href');
report(!root.text.includes('href="market-ai"')&&!root.text.includes('href="ai"'),'Marketing AI hidden from public navigation');
await fetchText('/cgma/ai',{marker:'청계상권 Marketing AI | 현재 비활성화',finalPath:'/cgma/market-ai'});
await fetchText('/cgma/member',{marker:'EKODI 통합인증센터',finalPath:'/cgma/member/'});
await fetchText('/cgma/store',{marker:'내 가게 운영 | 청계상권 AI',finalPath:'/cgma/store-admin'});
// The console was redesigned (d4b4577); assert the stable app shell + title instead of old copy.
const adminConsole=await fetchText('/cgma/admin',{marker:'id="adminApp"',finalPath:'/cgma/admin/'});
report(adminConsole.text.includes('<title>상인회 운영관리 | 청계면상인회</title>'),'admin console title');
await fetchText('/cgma/member-admin',{marker:'<title>EKODI Workspace Admin</title>',finalPath:'/cgma/admin/member',expectedRoute:'workspace-admin',expectedUpstream:''});
await fetchText('/cgma/resource?id=bylaws',{marker:'resource-detail.js',finalPath:'/cgma/resource/'});

try{
  const resources=await fetch(`${BASE}/cgma/api/resources?proof=${Date.now()}`,{cache:'no-store'}),data=await resources.json();
  const items=Array.isArray(data.items)?data.items:[],route=resources.headers.get('x-ekodi-route')||'',parking=items.find(item=>item.id==='parking-petition');
  const leaked=/drive\.google\.com|docs\.google\.com/i.test(JSON.stringify(items));
  report(resources.status===200&&route===EVIDENCE_ROUTE&&items.length>=20&&parking&&!parking.public_url&&!leaked,'/cgma/api/resources',`status=${resources.status} items=${items.length} route=${route}`);
}catch(error){report(false,'/cgma/api/resources',`error=${error.message}`)}

try{
  const support=await fetch(`${BASE}/cgma/api/resources?id=support-plan&proof=${Date.now()}`,{cache:'no-store'}),data=await support.json();
  report(support.status===200&&support.headers.get('x-ekodi-route')===EVIDENCE_ROUTE&&String(data.item?.body||'').includes('총사업비는 1억원')&&!data.item?.public_url,'internal support-plan content',`status=${support.status}`);
}catch(error){report(false,'internal support-plan content',`error=${error.message}`)}
try{
  const petition=await fetch(`${BASE}/cgma/api/parking-petition?proof=${Date.now()}`,{cache:'no-store'}),data=await petition.json();
  report(petition.status===200&&petition.headers.get('x-ekodi-route')===EVIDENCE_ROUTE&&Number.isFinite(Number(data.count)),'parking petition endpoint',`status=${petition.status}`);
}catch(error){report(false,'parking petition endpoint',`error=${error.message}`)}
try{
  const privatePetition=await fetch(`${BASE}/cgma/api/parking-petition?include_entries=1&proof=${Date.now()}`,{cache:'no-store'});
  report(privatePetition.status===401&&privatePetition.headers.get('x-ekodi-route')===EVIDENCE_ROUTE,'petition authorization boundary',`unauthenticated=${privatePetition.status} expected=401`);
}catch(error){report(false,'petition authorization boundary',`error=${error.message}`)}
try{
  const auth=await fetch(`${BASE}/cgma/api/admin-session?proof=${Date.now()}`,{cache:'no-store'});
  report(auth.status===401&&auth.headers.get('x-ekodi-route')===EVIDENCE_ROUTE,'admin authorization boundary',`unauthenticated=${auth.status} expected=401`);
}catch(error){report(false,'admin authorization boundary',`error=${error.message}`)}

// Association schedule (일정표): served on both public addresses, public read
// is open, and every write/manage path rejects anonymous callers.
for(const origin of [BASE+'/cgma','https://cgma.or.kr']){
  try{
    const page=await fetch(`${origin}/?proof=${Date.now()}`,{cache:'no-store'}),html=await page.text();
    report(page.status===200&&html.includes('id="scheduleApp"')&&html.includes('schedule-board.js'),`${origin} schedule section`,`status=${page.status}`);
    const list=await fetch(`${origin}/api/schedule?upcoming=3&proof=${Date.now()}`,{cache:'no-store'}),data=await list.json();
    const leaked=JSON.stringify(data).includes('updatedBy')||JSON.stringify(data).includes('created_by');
    report(list.status===200&&Array.isArray(data.items)&&Array.isArray(data.upcoming)&&!leaked,`${origin}/api/schedule public read`,`status=${list.status} items=${data.items?.length}`);
    const manage=await fetch(`${origin}/api/schedule?manage=1&proof=${Date.now()}`,{cache:'no-store'});
    const write=await fetch(`${origin}/api/schedule`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title:'probe',startDate:'2026-01-01'})});
    report(manage.status===401&&write.status===401,`${origin} schedule authorization boundary`,`manage=${manage.status} write=${write.status} expected=401`);
  }catch(error){report(false,`${origin} schedule`,`error=${error.message}`)}
}

// Privacy: public notices must never carry an editor e-mail address.
try{
  // Only the author field is checked: notice bodies may legitimately cite the association's contact address.
  const notices=await fetch(`${BASE}/cgma/api/notices?proof=${Date.now()}`,{cache:'no-store'}),data=await notices.json();
  const leaked=(Array.isArray(data.items)?data.items:[]).filter(item=>String(item.author||'').includes('@')).length;
  report(notices.status===200&&leaked===0,'public notices hide editor e-mail',`status=${notices.status} leaked=${leaked}`);
}catch(error){report(false,'public notices hide editor e-mail',`error=${error.message}`)}

// Representative address: cgma.or.kr serves directly and declares itself canonical.
try{
  const pub=await fetch(`https://cgma.or.kr/?proof=${Date.now()}`,{cache:'no-store',redirect:'manual'}),html=await pub.text();
  report(pub.status===200&&html.includes('<link rel="canonical" href="https://cgma.or.kr/">'),'cgma.or.kr self canonical',`status=${pub.status}`);
  const robots=await fetch(`https://cgma.or.kr/robots.txt?proof=${Date.now()}`,{cache:'no-store'}),rt=await robots.text();
  report(robots.status===200&&rt.includes('Sitemap: https://cgma.or.kr/sitemap.xml'),'cgma.or.kr robots.txt',`status=${robots.status}`);
  const map=await fetch(`https://cgma.or.kr/sitemap.xml?proof=${Date.now()}`,{cache:'no-store'}),mt=await map.text();
  report(map.status===200&&mt.includes('<loc>https://cgma.or.kr/</loc>'),'cgma.or.kr sitemap.xml',`status=${map.status}`);
}catch(error){report(false,'cgma.or.kr representative address',`error=${error.message}`)}

// Owner decision 2026-12-06: cgma.or.kr is the outside address of ekodi.kr/cgma.
// EKODI-owned surfaces on cgma.or.kr must come from ekodi.kr (alias header), legacy console stays reachable.
try{
  const admin=await fetch(`https://cgma.or.kr/admin/?proof=${Date.now()}`,{cache:'no-store',redirect:'manual'}),ah=await admin.text();
  report(admin.status===200&&admin.headers.get('x-ekodi-cgma-alias')==='ekodi.kr'&&ah.includes('청계면상인회'),'cgma.or.kr/admin = ekodi.kr/cgma/admin',`status=${admin.status} alias=${admin.headers.get('x-ekodi-cgma-alias')||'-'}`);
  const section=await fetch(`https://cgma.or.kr/admin/member?proof=${Date.now()}`,{cache:'no-store',redirect:'manual'}),sh=await section.text();
  const src=(sh.match(/src="(\/workspace-admin\.js[^"]*)"/)||[])[1]||'';
  report(section.status===200&&section.headers.get('x-ekodi-cgma-alias')==='ekodi.kr'&&Boolean(src),'cgma.or.kr/admin/member = ekodi.kr site admin',`status=${section.status} script=${src||'-'}`);
  if(src){const script=await fetch(new URL(src,'https://cgma.or.kr'),{cache:'no-store'}),st=await script.text();
    report(script.status===200&&/["']cgma\.or\.kr["']\s*:\s*["']\/cgma["']/.test(st),'cgma.or.kr site admin runtime is alias-aware',`status=${script.status} bytes=${st.length}`);}
  const ops=await fetch(`https://cgma.or.kr/operations-admin/?proof=${Date.now()}`,{cache:'no-store',redirect:'manual'});
  report([200,308].includes(ops.status),'cgma.or.kr legacy operations console reachable',`status=${ops.status}`);
}catch(error){report(false,'cgma.or.kr alias surfaces',`error=${error.message}`)}

console.log(`RESULT ${failures===0?'ALL_PASS':`FAILURES=${failures}`}`);
process.exitCode=failures?1:0;
