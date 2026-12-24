// CGMA-HEADER-UNIFY-001 (2026-12-24 회장 지시): 상인회 모든 화면의 머리 오른쪽은 이 파일만 그린다.
//  로그인 전 「로그인」 / 로그인 후 「사용자명」(→ 마이페이지) · 「로그아웃」. 관리 버튼·내 계정·정회원 신청은 머리에 두지 않는다
//  (관리는 마이페이지 「사이트관리」, 정회원 신청은 마이페이지 「회원상태」).
// 2026-12-19 회장 결정: 로그인한 사람에게 하단 「회원」은 「마이페이지」(/my/)로 보인다.
// 표시용일 뿐 — 마이페이지와 각 화면은 서버에서 권한을 다시 확인한다.
(()=>{'use strict';
 const KEY=/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;
 const SB='https://renzehysxirjilvdxacv.supabase.co';
 const SB_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
 const MY=location.hostname==='cgma.or.kr'||location.hostname==='www.cgma.or.kr'?'/my/':'/cgma/my/';
 const HOME=MY.replace(/my\/$/,'');
 function currentSession(){try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i)||'';if(!KEY.test(k))continue;const raw=JSON.parse(localStorage.getItem(k)||'null');const s=raw?.currentSession||raw?.session||raw;if(s?.refresh_token||(s?.access_token&&(!s.expires_at||Number(s.expires_at)*1000>Date.now())))return s}}catch{}return null}
 function displayName(s){const m=s?.user?.user_metadata||{};const name=String(m.full_name||m.name||'').trim();if(name)return name.slice(0,20);return String(s?.user?.email||'').split('@')[0].slice(0,20)||'마이페이지'}
 // 로그인하면 보던 화면으로 돌아온다(일회용 로그인 표식·구획 표시는 빼고).
 function loginHref(){return 'https://ekodi.kr/auth/?site=cgma&direct=1&return_to='+encodeURIComponent(location.origin+location.pathname+location.search)}
 function signOut(event){
  event?.preventDefault();
  const token=currentSession()?.access_token;
  try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i)||'';if(KEY.test(k))localStorage.removeItem(k)}}catch{}
  // 이 기기의 로그인만 끝낸다(다른 기기는 그대로). 실패해도 이 브라우저에서는 이미 로그아웃된 상태다.
  if(token)try{fetch(SB+'/auth/v1/logout?scope=local',{method:'POST',keepalive:true,headers:{apikey:SB_KEY,authorization:'Bearer '+token}}).catch(()=>{})}catch{}
  if(location.pathname.startsWith(MY))location.assign(HOME);else location.reload();
 }
 function control(tag,cls,text){const n=document.createElement(tag);n.className='nav-cta '+cls;n.textContent=text;return n}
 function paintTools(s){
  const tools=document.querySelector('header.cgma-shared-header .cgma-header-tools');if(!tools)return;
  const name=s?displayName(s):'';const state=s?'in:'+name:'out';
  if(tools.dataset.cgmaAccount===state)return;
  tools.dataset.cgmaAccount=state;
  if(!s){const a=control('a','cgma-login-link','로그인');a.href=loginHref();tools.replaceChildren(a);return}
  const user=control('a','cgma-user-link',name);user.href=MY;user.dataset.cgmaMypage='1';user.title=name+' · 마이페이지';user.setAttribute('aria-label',name+' 마이페이지');
  if(location.pathname.startsWith(MY))user.setAttribute('aria-current','page');
  const out=control('button','cgma-logout','로그아웃');out.type='button';out.addEventListener('click',signOut);
  tools.replaceChildren(user,out);
 }
 function paint(){
  const s=currentSession();
  paintTools(s);
  for(const a of document.querySelectorAll('#cgmaMoreMenu a[data-home-section="member"]'))a.hidden=Boolean(s);
  if(!s)return;
  for(const a of document.querySelectorAll('a[data-home-section="member"],.cgma-mobile-dock a.primary-dock')){
   if(a.dataset.cgmaMypage)continue;
   const dock=a.classList.contains('primary-dock');
   a.dataset.cgmaMypage='1';a.href=MY;a.removeAttribute('aria-current');
   if(dock){const mark=a.querySelector('span');a.replaceChildren(...(mark?[mark]:[]),document.createTextNode('마이'));a.setAttribute('aria-label','마이페이지')}
   else a.textContent='마이페이지';
  }
 }
 // 홈은 cgma-home-nav.js가 「더보기」를 연다. 나머지 화면은 여기서 연다.
 function moreMenu(){
  const toggle=document.getElementById('cgmaMoreToggle'),menu=document.getElementById('cgmaMoreMenu');
  if(!toggle||!menu||document.querySelector('header [data-cgma-home-tab]'))return;
  const set=open=>{menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open));if(!open)return;
   const r=toggle.closest('header').getBoundingClientRect(),t=toggle.getBoundingClientRect(),w=menu.getBoundingClientRect().width;
   menu.style.left=Math.max(8,Math.min(t.right-r.left-w,r.width-w-8))+'px';menu.style.right='auto';menu.style.top=(t.bottom-r.top+4)+'px'};
  toggle.addEventListener('click',()=>set(menu.hidden));
  document.addEventListener('click',e=>{if(!e.target.closest?.('#cgmaMoreMenu,#cgmaMoreToggle'))set(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){set(false);toggle.focus()}});
 }
 // 자체 로그인 처리가 없는 화면(머리에 data-cgma-auth-return)만 통합 로그인 복귀 표식을 여기서 세션으로 바꾼다.
 async function consumeReturn(){
  if(!document.querySelector('header[data-cgma-auth-return]'))return;
  const h=new URLSearchParams(location.hash.slice(1)),token=h.get('ekodi_token');if(!token)return;
  history.replaceState(null,'',location.pathname+location.search);
  try{
   const r=await fetch(SB+'/auth/v1/verify',{method:'POST',headers:{apikey:SB_KEY,'content-type':'application/json'},body:JSON.stringify({token_hash:token,type:h.get('ekodi_type')||'email'})});
   const d=await r.json().catch(()=>({}));if(!r.ok||!d.access_token)return;
   localStorage.setItem('sb-renzehysxirjilvdxacv-auth-token',JSON.stringify({access_token:d.access_token,refresh_token:d.refresh_token,token_type:d.token_type||'bearer',expires_in:d.expires_in,expires_at:d.expires_at||Math.floor(Date.now()/1000)+Number(d.expires_in||3600),user:d.user||{}}));
  }catch{}
 }
 async function start(){
  paint();moreMenu();
  await consumeReturn();
  try{await window.CGMA_PROGRAMS?.whenAuthReady?.()}catch{}
  paint();
 }
 // 홈 화면 안 구획 전환(data-home-section)보다 먼저 받아 마이페이지로 이동한다.
 document.addEventListener('click',e=>{const a=e.target instanceof Element?e.target.closest('a[data-cgma-mypage]'):null;if(a)e.stopImmediatePropagation()},true);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 window.addEventListener('storage',e=>{if(!e.key||KEY.test(e.key))paint()});
 window.addEventListener('pageshow',paint);
 window.addEventListener('focus',paint);
 // 화면 자체 로그인·갱신·로그아웃 뒤 머리를 바로 맞춘다.
 window.addEventListener('cgma:auth',paint);
})();
