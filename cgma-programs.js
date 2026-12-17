// CGMA-PROGRAMS-001: 청계면상인회 행사·활동 레지스트리(단일 원본 public.cgma_programs)의 화면 투영과
// 사용자 화면 직접관리. 공개 목록은 읽기 전용 RPC, 관리 버튼은 서버(DB)가 상인회 관리자임을
// 확인한 뒤에만 보이며 모든 쓰기는 RPC 내부에서 매번 다시 권한을 검사한다(fail-closed).
(()=>{
'use strict';
const SUPABASE='https://renzehysxirjilvdxacv.supabase.co';
const KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const SESSION_KEY='sb-renzehysxirjilvdxacv-auth-token';
const RETURN_KEY='ekodi_return';
let authReturnError='';
let sdkPromise;
function supabaseClient(){
  sdkPromise=sdkPromise||import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
    .then(({createClient})=>createClient(SUPABASE,KEY,{auth:{detectSessionInUrl:false,persistSession:true}}));
  return sdkPromise;
}
// The central auth hub replaces the URL hash with a one-time OTP. Consume it on
// this origin before the site-admin check, and restore the requested manage view.
const authReady=(async()=>{
  const current=new URL(location.href);
  const hash=new URLSearchParams(current.hash.replace(/^#/,''));
  const tokenHash=hash.get('ekodi_token');
  const requestedView=current.searchParams.get(RETURN_KEY);
  if(!tokenHash&&requestedView===null)return;
  current.searchParams.delete(RETURN_KEY);
  current.hash=requestedView==='manage'?'manage':'';
  // Never leave a one-time OTP in browser history or logs.
  history.replaceState({},document.title,current.pathname+current.search+current.hash);
  if(!tokenHash){
    authReturnError='통합 로그인에서 복귀하지 못했습니다. 다시 로그인해 주세요.';
    return;
  }
  try{
    const sb=await supabaseClient();
    const {data,error}=await sb.auth.verifyOtp({token_hash:tokenHash,type:hash.get('ekodi_type')||'email'});
    if(error||!data?.session?.access_token)throw new Error('invalid_auth_handoff');
  }catch{
    authReturnError='통합 로그인 연결이 완료되지 않았습니다. 통합 로그인을 다시 시도해 주세요.';
  }
})();

const route=v=>window.CGMA_ROUTE?.route?window.CGMA_ROUTE.route(v):v;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STATUS_ORDER={'모집중':0,'준비':1,'마감':2,'종료':3};
const STATUS_LABEL={'모집중':'모집 중','준비':'예정','마감':'마감','종료':'종료'};
const CATEGORIES=['교육','행사·축제','모집·신청','설문','공지'];

function token(){
  try{
    const raw=localStorage.getItem(SESSION_KEY);if(!raw)return null;
    const s=JSON.parse(raw);
    if(typeof s?.access_token!=='string'||s.access_token.length<20)return null;
    if(Number(s.expires_at)&&Number(s.expires_at)*1000<Date.now())return null;
    return s.access_token;
  }catch{return null}
}
// An expired but refreshable EKODI session must not send users into a
// repeated login loop. Supabase refreshes it with the existing refresh token.
async function sessionToken(){
  await authReady;
  const active=token();
  if(active)return active;
  let saved;
  try{saved=JSON.parse(localStorage.getItem(SESSION_KEY)||'null')}catch{return null}
  if(!saved?.refresh_token)return null;
  try{
    const sb=await supabaseClient();
    const {data,error}=await sb.auth.getSession();
    return error?null:(data?.session?.access_token||null);
  }catch{return null}
}
async function rpc(fn,body,{auth=false,timeout=12000}={}){
  const t=auth?await sessionToken():null;
  if(auth&&!t)throw Object.assign(new Error('login_required'),{code:'login_required'});
  const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),timeout);
  try{
    const res=await fetch(`${SUPABASE}/rest/v1/rpc/${fn}`,{
      method:'POST',cache:'no-store',signal:ctrl.signal,
      headers:{apikey:KEY,'content-type':'application/json',authorization:'Bearer '+(t||KEY)},
      body:JSON.stringify(body||{})
    });
    const data=await res.json().catch(()=>null);
    // Keep the server's short reason (e.g. already_registered) so pages can show a precise message.
    if(!res.ok)throw Object.assign(new Error('http_'+res.status+(data&&typeof data.message==='string'?':'+data.message.slice(0,80):'')),{code:res.status===401?'login_required':'unavailable',reason:data&&typeof data.message==='string'?data.message.slice(0,80):''});
    return data;
  }finally{clearTimeout(timer)}
}
// Only a positive server answer opens management UI. Any error = not an admin (fail-closed).
let adminCheck;
async function isAdmin(){
  if(!await sessionToken())return false;
  adminCheck=adminCheck||rpc('cgma_is_site_admin',{},{auth:true}).then(v=>v===true).catch(()=>false);
  return adminCheck;
}
function loginUrl({selectProvider=false}={}){
  const back=new URL(location.href);
  if(back.hash==='#manage'){
    // The auth hub overwrites the hash; keep the intended view in the URL query.
    back.hash='';
    back.searchParams.set(RETURN_KEY,'manage');
  }else if(back.hash.startsWith('#ekodi_token='))back.hash='';
  return 'https://ekodi.kr/auth/?site=cgma'+(selectProvider?'':'&direct=1')+'&return_to='+encodeURIComponent(back.href);
}
// Assembly-specific self-service uses the existing refreshed EKODI session.
async function rosterSelf(input){
  if(location.origin!=='https://ekodi.kr')return {status:'unavailable'};
  const t=await sessionToken();if(!t)return {status:'identity_required'};
  const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),12000);
  const method=input===undefined?'GET':'POST';
  try{
    const headers={authorization:'Bearer '+t};
    if(method==='POST')headers['content-type']='application/json';
    const res=await fetch('/api/control/storage/google/cheonggye-members/self',{
      method,headers,cache:'no-store',credentials:'same-origin',signal:ctrl.signal,
      ...(method==='POST'?{body:JSON.stringify({store:input.store,name:input.name,phone:input.phone})}:{})
    });
    const data=await res.json().catch(()=>null);
    const expected={confirmed:200,verification_required:200,review_pending:method==='POST'?202:200,identity_required:401,invalid_input:400,already_linked:409,retry_later:429,unavailable:503};
    if(!data||res.status!==expected[data.status])return {status:'unavailable'};
    if(data.status==='confirmed'){
      const p=data.profile;
      if(method!=='GET'||!p||!['storeId','store','name','phone'].every(k=>typeof p[k]==='string'&&p[k].length))return {status:'unavailable'};
      return {status:'confirmed',profile:{storeId:p.storeId,store:p.store,name:p.name,phone:p.phone}};
    }
    return {status:data.status};
  }catch{return {status:'unavailable'}}finally{clearTimeout(timer)}
}

// The reviewer is checked by the authoritative account-specific office RPC.
async function rosterReviewAuthority(){
  if(location.origin!=='https://ekodi.kr')return false;
  try{return await rpc('cgma_roster_review_authority',{},{auth:true})===true;}catch{return false;}
}
async function rosterReview(input){
  if(location.origin!=='https://ekodi.kr')return {status:'unavailable'};
  const t=await sessionToken();if(!t)return {status:'identity_required'};
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);
  try{
    const method=input===undefined?'GET':'POST',headers={authorization:'Bearer '+t};
    if(method==='POST')headers['content-type']='application/json';
    const res=await fetch('/api/control/storage/google/cheonggye-members/self/review',{
      method,headers,cache:'no-store',credentials:'same-origin',signal:ctrl.signal,
      ...(method==='POST'?{body:JSON.stringify({personId:input.personId,storeId:input.storeId,version:input.version,reviewMethod:input.reviewMethod})}:{})
    });
    const data=await res.json().catch(()=>null);
    if(method==='GET'&&res.ok&&data?.status==='review_queue'&&Array.isArray(data.items)&&data.items.length<=100)return data;
    const expected={confirmed:200,identity_required:401,forbidden:403,invalid_input:400,conflict:409,review_required:409,unavailable:503};
    return data&&Object.hasOwn(expected,data.status)&&res.status===expected[data.status]?{status:data.status}:{status:'unavailable'};
  }catch{return {status:'unavailable'}}finally{clearTimeout(timer);}
}

// Member materials must come from the fresh authenticated broker, never the public plan.
async function assemblyMaterials(){
  if(location.origin!=='https://ekodi.kr')return {status:'unavailable'};
  const t=await sessionToken();if(!t)return {status:'identity_required'};
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);
  try{
    const res=await fetch(SUPABASE+'/functions/v1/membership-api/cgma-assembly-2026-materials',{method:'GET',headers:{apikey:KEY,authorization:'Bearer '+t},cache:'no-store',credentials:'omit',signal:ctrl.signal});
    const d=await res.json().catch(()=>null);
    if(res.ok&&d?.status==='agenda_only'&&Number.isSafeInteger(d.publishedRevision)&&Array.isArray(d.agenda))return {status:'agenda_only',publishedRevision:d.publishedRevision,agenda:d.agenda};
    if(res.ok&&d?.status==='released'&&Number.isSafeInteger(d.publishedRevision)&&Array.isArray(d.agenda)&&Array.isArray(d.materials?.progress)&&Array.isArray(d.materials?.budgetLines)&&Number.isFinite(d.materials?.budgetTotal))return {status:'released',publishedRevision:d.publishedRevision,agenda:d.agenda,materials:d.materials};
    if(res.ok&&d?.status==='withheld')return {status:'withheld'};
    if(res.status===401)return {status:'identity_required'};
    if(res.status===403)return {status:'verification_required'};
    return {status:'unavailable'};
  }catch{return {status:'unavailable'}}finally{clearTimeout(timer);}
}

// Only the existing authenticated server broker may perform a verified RSVP.
// Do not use the browser-callable legacy write RPC for verified participation.
async function verifiedRsvp(input){
  if(location.origin!=='https://ekodi.kr')throw Object.assign(new Error('unavailable'),{code:'unavailable'});
  const t=await sessionToken();if(!t)throw Object.assign(new Error('login_required'),{code:'login_required'});
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);
  try{
    const body=input.choice==='불참'?{choice:input.choice,publishedRevision:input.publishedRevision}:{choice:input.choice,publishedRevision:input.publishedRevision,storeId:input.storeId,name:input.name,phone:input.phone,participationType:input.participationType};
    const res=await fetch(SUPABASE+'/functions/v1/membership-api/cgma-assembly-2026-rsvp',{method:'POST',headers:{apikey:KEY,authorization:'Bearer '+t,'content-type':'application/json'},cache:'no-store',credentials:'omit',signal:ctrl.signal,body:JSON.stringify(body)});
    const data=await res.json().catch(()=>null);
    if(!res.ok||data?.ok!==true||data.status!=='saved'){
      const allowed=['verification_required','store_already_registered','stale_revision','attendance_locked','invalid_input','identity_required','pending_proxy_request','special_request_store_mismatch','application_closed','membership_fees_unconfirmed','membership_approval_required'];
      const code=allowed.includes(data?.status)?data.status:'unavailable';
      throw Object.assign(new Error(code),{code});
    }
    return true;
  }finally{clearTimeout(timer);}
}

// Shared Google-auth status for the public education registration header.
// Only the Supabase Auth service can confirm a signed-in user; tokens alone do not
// grant any education roster or CGMA administration rights.
async function currentUser(){
  await authReady;
  try{
    const sb=await supabaseClient();
    const {data,error}=await sb.auth.getUser();
    return error?null:(data?.user||null);
  }catch{return null}
}
// Local sign-out clears this browser's EKODI session without revoking all other devices.
async function signOut(){
  await authReady;
  const sb=await supabaseClient();
  const {error}=await sb.auth.signOut({scope:'local'});
  if(error)throw error;
  adminCheck=undefined;
}
function safeHref(v){
  const raw=String(v||'');
  // Existing registry records still use the pre-split management deep link.
  const s=raw==='/programs/ai-marketing-2026/#manage'?'/programs/ai-marketing-2026/manage/':raw;
  if(/^https:\/\//i.test(s))return s;
  if(s.startsWith('/'))return route(s);
  return '';
}
function presentation(p,today){
  const iso=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:"";
  const href=String(p.apply_url||"");
  const festival=/(?:^|\/)festival\/2026\/(?:apply|coupon)(?:\/|$|[?#])/.test(href);
  const mnu=/(?:^|\/)programs\/mnu-accelerator-2026(?:\/|$|[?#])/.test(href);
  const start=iso(p.starts_on),end=iso(p.ends_on)||(festival?"2026-10-28":"");
  let status=p.status;
  // 2026-12-16: 교육은 시작일이 지나면 모집 자동 종료. 모집 연장 마감일(apply_until)이 오늘 이후면 계속 모집.
  const extended=iso(p.apply_until)&&iso(p.apply_until)>=today;
  if(p.category==="교육"&&status==="모집중"&&start&&start<=today&&!extended)status="마감";
  if(status==="종료"||(end&&end<today))return {...p,displayStatus:"종료",phase:"past"};
  if(mnu&&today>"2026-11-10"&&status==="모집중")status="마감";
  if(start&&start>today)return {...p,displayStatus:status==="모집중"?"모집 중":status==="마감"?"접수 마감":"예정",phase:"soon"};
  if(status==="마감"&&start&&end&&start<=today&&today<=end)return {...p,displayStatus:"진행 중",phase:"now"};
  if(status==="모집중")return {...p,displayStatus:"모집 중",phase:"now"};
  if(status==="준비")return {...p,displayStatus:"예정",phase:"soon"};
  return {...p,displayStatus:"마감",phase:"past"};
}
const todayKst=()=>new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
function compactRow(p,{admin=false}={}){
  const href=safeHref(p.apply_url);
  const active=p.phase!=='past';
  return `<article class="cgp-list-row${p.is_public===false?' cgp-hidden':''}" data-phase="${esc(p.phase)}"><div class="cgp-list-title"><span class="cgp-state">${esc(p.displayStatus)}${p.is_public===false?' · 비공개':''}</span><h3>${href?`<a href="${esc(href)}">${esc(p.title)}</a>`:esc(p.title)}</h3>${active&&p.period_label?`<p>${esc(p.period_label)}</p>`:''}</div>${admin?`<button type="button" class="cgp-edit" data-edit="${esc(p.id)}">수정</button>`:active&&href?`<a class="cgp-list-link" href="${esc(href)}">${p.displayStatus==='모집 중'?'신청':'안내'}</a>`:''}</article>`;
}
function card(p,{admin=false}={}){
  const href=safeHref(p.apply_url);
  const img=safeHref(p.image_url);
  const st=p.displayStatus||STATUS_LABEL[p.status]||p.status;
  return `<article class="cgp-card${p.is_public===false?' cgp-hidden':''}" data-status="${esc(p.status)}">
    ${img?`<div class="cgp-thumb"><img src="${esc(img)}" alt="" loading="lazy" decoding="async"></div>`:''}
    <div class="cgp-body">
      <div class="cgp-tags"><span class="cgp-status st-${esc(p.status)}">${esc(st)}</span><span class="cgp-cat">${esc(p.category)}</span>${p.is_public===false?'<span class="cgp-cat">비공개</span>':''}</div>
      <h3>${esc(p.title)}</h3>
      ${p.period_label?`<p class="cgp-when">${esc(p.period_label)}</p>`:''}
      ${p.summary?`<p class="cgp-sum">${esc(p.summary)}</p>`:''}
      <div class="cgp-actions">
        ${href?`<a class="cgp-go" href="${esc(href)}"${/^https:/i.test(href)?' target="_blank" rel="noopener"':''}>${esc(p.displayStatus==='모집 중'?(p.apply_label||'신청하기'):'안내 보기')} →</a>`:''}
        ${admin&&p.manage_url?`<a class="cgp-manage" href="${esc(safeHref(p.manage_url))}">신청현황 관리</a>`:''}
        ${admin?`<button type="button" class="cgp-edit" data-edit="${esc(p.id)}">수정</button>`:''}
      </div>
    </div>
  </article>`;
}
function expireStatic(){
  const today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
  document.querySelectorAll('[data-expires]').forEach(el=>{if(el.dataset.expires&&today>el.dataset.expires)el.hidden=true});
}

/* ---------- 홈: 지금 참여할 수 있는 활동 ---------- */
async function homeStrip(el){
  const grid=el.querySelector('[data-programs-grid]'),tabs=el.querySelector('[data-home-event-tabs]');
  if(!grid)return;
  const buttons=[...(tabs?.querySelectorAll('[data-home-event-phase]')||[])];
  let list=[],phase='now';
  const inEvents=()=>document.body.dataset.homeView==='events';
  const pick=key=>list.filter(p=>p.phase===key);
  const assemblyEntry=()=>el.querySelector('[data-assembly-entry][data-public-phase]');
  function render(){
    if(tabs)tabs.hidden=!inEvents();
    buttons.forEach(b=>{const chosen=b.dataset.homeEventPhase===phase;b.setAttribute('aria-selected',String(chosen));b.tabIndex=chosen?0:-1;b.querySelector('span').textContent=String(pick(b.dataset.homeEventPhase).length+(assemblyEntry()?.dataset.publicPhase===b.dataset.homeEventPhase?1:0));});
    if(inEvents()){grid.setAttribute('role','tabpanel');grid.setAttribute('aria-labelledby','home-event-'+phase);}
    else{grid.removeAttribute('role');grid.removeAttribute('aria-labelledby');}
    if(el.dataset.state==='error'){grid.innerHTML='<p class="cgp-empty">행사 목록을 불러오지 못했습니다. 전체 행사 보기에서 다시 확인해 주세요.</p>';return;}
    if(el.dataset.state!=='live')return;
    const items=inEvents()?pick(phase):list.filter(p=>p.phase!=='past').slice(0,5);
    const assembly=assemblyEntry();
    if(assembly)assembly.hidden=inEvents()?assembly.dataset.publicPhase!==phase:assembly.dataset.publicPhase==='past';
    grid.innerHTML=items.length?items.map(p=>compactRow(p)).join(''):assembly&&!assembly.hidden?'':'<p class="cgp-empty">'+(inEvents()?'해당 상태의 행사가 없습니다.':'현재 진행·예정된 활동이 없습니다.')+'</p>';
  }
  buttons.forEach((b,i)=>{const choose=next=>{phase=next.dataset.homeEventPhase;render();next.focus();};b.addEventListener('click',()=>choose(b));b.addEventListener('keydown',e=>{let n;if(e.key==='ArrowRight')n=(i+1)%buttons.length;else if(e.key==='ArrowLeft')n=(i+buttons.length-1)%buttons.length;else if(e.key==='Home')n=0;else if(e.key==='End')n=buttons.length-1;else return;e.preventDefault();choose(buttons[n]);});});
  new MutationObserver(render).observe(document.body,{attributes:true,attributeFilter:['data-home-view']});
  el.addEventListener('cgma-assembly-ready',render);
  try{const rows=await rpc('cgma_programs_public');if(!Array.isArray(rows))throw Error('invalid_programs');list=rows.filter(p=>p.is_public!==false).map(p=>presentation(p,todayKst())).sort((a,b)=>(a.phase==='soon')-(b.phase==='soon')||(Number(a.sort_order||0)-Number(b.sort_order||0)));el.dataset.state='live';}
  catch(e){console.warn('[cgma-programs] public list unavailable',e?.code||e);el.dataset.state='error';}
  render();
  if(await isAdmin()){
    const head=el.querySelector('.cgp-head');
    if(head&&!head.querySelector('.cgp-admin-link')){
      const a=document.createElement('a');a.className='cgp-admin-link';a.href=route('/programs/#manage');a.textContent='＋ 행사·활동 등록·관리';
      head.append(a);
    }
  }
}

/* ---------- /programs/ 허브 ---------- */
const FIELDS=[
  ['title','제목','text',{required:true,maxlength:80}],
  ['category','분류','select',{options:CATEGORIES}],
  ['status','상태','select',{options:['준비','모집중','마감','종료']}],
  ['period_label','기간 표시','text',{maxlength:60,placeholder:'예: 11.13(금) – 1.1(금) · 매주 금 2시간'}],
  ['starts_on','시작일','date',{}],
  ['ends_on','종료일','date',{}],
  ['apply_until','모집 연장 마감일 (교육 시작 후에도 받을 때만)','date',{}],
  ['summary','소개 (300자 이내)','textarea',{maxlength:300}],
  ['apply_url','신청·안내 주소','text',{placeholder:'/programs/... 또는 https://...'}],
  ['apply_label','버튼 문구','text',{maxlength:30,placeholder:'예: 참가 신청'}],
  ['manage_url','신청현황 관리 주소 (관리자만 보임)','text',{placeholder:'/programs/.../#manage'}],
  ['image_url','대표 이미지 주소 (선택)','text',{placeholder:'/festival/... 또는 https://...'}],
  ['sort_order','정렬 순서 (작을수록 앞)','number',{min:0,max:9999}],
  ['is_public','홈페이지에 공개','checkbox',{}]
];
function editorHtml(){
  return `<form class="cgp-editor" id="cgpEditor" hidden novalidate>
    <div class="cgp-editor-head"><strong id="cgpEditorTitle">새 행사·활동 등록</strong><button type="button" class="cgp-x" data-close>닫기</button></div>
    <input type="hidden" name="id">
    <div class="cgp-editor-grid">${FIELDS.map(([n,l,t,o])=>{
      const id='cgp-f-'+n;
      if(t==='select')return `<label for="${id}">${l}<select id="${id}" name="${n}">${o.options.map(x=>`<option>${x}</option>`).join('')}</select></label>`;
      if(t==='textarea')return `<label for="${id}" class="wide">${l}<textarea id="${id}" name="${n}" rows="3" maxlength="${o.maxlength}"></textarea></label>`;
      if(t==='checkbox')return `<label for="${id}" class="cgp-check"><input type="checkbox" id="${id}" name="${n}" checked> ${l}</label>`;
      return `<label for="${id}">${l}<input id="${id}" name="${n}" type="${t}"${o.maxlength?` maxlength="${o.maxlength}"`:''}${o.placeholder?` placeholder="${esc(o.placeholder)}"`:''}${o.min!=null?` min="${o.min}" max="${o.max}"`:''}${o.required?' required':''}></label>`;
    }).join('')}</div>
    <p class="cgp-msg" id="cgpMsg" role="status"></p>
    <div class="cgp-editor-actions"><button type="submit" class="cgp-save">저장</button><button type="button" data-close>취소</button></div>
  </form>`;
}
async function hub(el){
  const lists={now:el.querySelector('[data-group="now"]'),soon:el.querySelector('[data-group="soon"]'),past:el.querySelector('[data-group="past"]')};
  let admin=false,rows=[];
  const tabButtons=[...el.querySelectorAll('[data-phase-tab]')];
  function selectPhase(phase,focus=false){
    for(const b of tabButtons){const chosen=b.dataset.phaseTab===phase;b.setAttribute('aria-selected',String(chosen));b.tabIndex=chosen?0:-1;if(chosen&&focus)b.focus();}
    for(const [key,node] of Object.entries(lists)){if(node)node.closest('section').hidden=key!==phase;}
  }
  tabButtons.forEach((b,i)=>{b.addEventListener('click',()=>selectPhase(b.dataset.phaseTab));b.addEventListener('keydown',e=>{let next;if(e.key==='ArrowRight')next=(i+1)%tabButtons.length;else if(e.key==='ArrowLeft')next=(i+tabButtons.length-1)%tabButtons.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabButtons.length-1;else return;e.preventDefault();selectPhase(tabButtons[next].dataset.phaseTab,true);});});
  if(tabButtons.length)selectPhase('now');
  async function load(){
    try{
      if(admin){const r=await rpc('cgma_programs_admin_list',{}, {auth:true});if(r?.ok)rows=r.rows;else throw new Error(r?.error)}
      else rows=await rpc('cgma_programs_public');
    }catch(e){
      el.querySelector('[data-programs-error]').hidden=false;
      console.warn('[cgma-programs] list unavailable',e?.code||e);return;
    }
    el.querySelector('[data-programs-error]').hidden=true;
    const projected=rows.map(p=>presentation(p,todayKst()));
    const pick=phase=>projected.filter(p=>p.phase===phase).sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0));
    const fill=(node,items,empty)=>{if(node)node.innerHTML=items.length?items.map(p=>compactRow(p,{admin})).join(''):`<p class="cgp-empty">${empty}</p>`};
    fill(lists.now,pick('now'),'진행·모집 중인 활동이 없습니다.');
    fill(lists.soon,pick('soon'),'예정된 활동이 곧 안내됩니다.');
    fill(lists.past,pick('past'),'지난 활동이 없습니다.');
    tabButtons.forEach(b=>{const count=pick(b.dataset.phaseTab).length;b.querySelector('span').textContent=String(count);});
  }
  await load();
  admin=await isAdmin();
  const bar=el.querySelector('[data-admin-bar]');
  if(!admin){
    if(location.hash==='#manage'&&bar){
      bar.hidden=false;
      bar.innerHTML=`<p>행사·활동 등록은 상인회 관리자 계정으로 로그인하면 이 화면에서 바로 할 수 있습니다.</p><a class="cgp-go" href="${esc(loginUrl())}">Google로 로그인 →</a>`;
    }
    return;
  }
  document.documentElement.classList.add('cgma-can-manage');
  bar.hidden=false;
  bar.innerHTML=`<p><b>관리자 모드</b> · 비공개 항목까지 보입니다. 변경 내용은 누가·언제 바꿨는지 기록됩니다.</p><button type="button" class="cgp-add" id="cgpAdd">＋ 새 행사·활동 등록</button>`;
  bar.insertAdjacentHTML('afterend',editorHtml());
  const form=el.querySelector('#cgpEditor'),msg=el.querySelector('#cgpMsg');
  const openEditor=item=>{
    form.reset();form.elements.id.value=item?.id||'';
    el.querySelector('#cgpEditorTitle').textContent=item?'행사·활동 수정':'새 행사·활동 등록';
    FIELDS.forEach(([n,,t])=>{const f=form.elements[n];if(!f)return;
      if(t==='checkbox')f.checked=item?item[n]!==false:true;
      else if(item&&item[n]!=null)f.value=item[n];
      else if(n==='sort_order')f.value=100;
    });
    msg.textContent='';form.hidden=false;form.elements.title.focus();form.scrollIntoView({block:'start',behavior:'smooth'});
  };
  el.querySelector('#cgpAdd').addEventListener('click',()=>openEditor(null));
  form.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>{form.hidden=true}));
  el.addEventListener('click',ev=>{const b=ev.target.closest('[data-edit]');if(!b)return;openEditor(rows.find(r=>r.id===b.dataset.edit))});
  form.addEventListener('submit',async ev=>{
    ev.preventDefault();
    const p={};FIELDS.forEach(([n,,t])=>{const f=form.elements[n];p[n]=t==='checkbox'?f.checked:f.value.trim()});
    if(form.elements.id.value)p.id=form.elements.id.value;
    if(p.title.length<2){msg.textContent='제목을 2자 이상 적어 주세요.';form.elements.title.focus();return}
    for(const k of ['apply_url','manage_url','image_url'])if(p[k]&&!/^(\/|https:\/\/)/.test(p[k])){msg.textContent='주소는 /로 시작하거나 https://로 시작해야 합니다.';form.elements[k].focus();return}
    if(p.starts_on&&p.ends_on&&p.ends_on<p.starts_on){msg.textContent='종료일이 시작일보다 빠릅니다.';return}
    const btn=form.querySelector('.cgp-save');btn.disabled=true;msg.textContent='저장 중…';
    try{
      const r=await rpc('cgma_programs_admin_save',{p},{auth:true});
      if(!r?.ok)throw Object.assign(new Error(r?.error),{code:r?.error});
      msg.textContent='저장했습니다.';form.hidden=true;await load();
    }catch(e){
      msg.textContent=({tenant_admin_required:'관리자 권한이 확인되지 않았습니다. 다시 로그인해 주세요.',login_required:'로그인이 만료되었습니다. 다시 로그인해 주세요.',invalid:'입력값을 확인해 주세요(날짜·주소 형식).',duplicate_slug:'같은 이름의 항목이 이미 있습니다.'})[e.code]||'저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    }finally{btn.disabled=false}
  });
  await load();
  if(location.hash==='#manage')bar.scrollIntoView({block:'start'});
}

window.CGMA_PROGRAMS=Object.freeze({rpc,token,sessionToken,isAdmin,loginUrl,rosterSelf,rosterReviewAuthority,rosterReview,assemblyMaterials,verifiedRsvp,currentUser,signOut,whenAuthReady:()=>authReady,authError:()=>authReturnError,route,esc});
function boot(){
  expireStatic();
  const strip=document.getElementById('cgmaProgramsStrip');if(strip)homeStrip(strip);
  const h=document.getElementById('programsHub');if(h)hub(h);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
