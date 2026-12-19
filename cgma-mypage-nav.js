// 2026-12-19 회장 결정: 로그인한 사람에게 상인회 머리의 「회원·가입」과 하단 「회원」은 「마이페이지」(/my/)로 보인다.
// 표시용일 뿐 — 마이페이지와 각 화면은 서버에서 권한을 다시 확인한다. 로그인 전에는 그대로 가입 화면으로 간다.
(()=>{'use strict';
 const KEY=/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;
 const MY=location.hostname==='cgma.or.kr'||location.hostname==='www.cgma.or.kr'?'/my/':'/cgma/my/';
 function currentSession(){try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i)||'';if(!KEY.test(k))continue;const raw=JSON.parse(localStorage.getItem(k)||'null');const s=raw?.currentSession||raw?.session||raw;if(s?.access_token||s?.refresh_token)return s}}catch{}return null}
 function signedIn(){return Boolean(currentSession())}
 // 2026-12-19 회장 요청: 「더보기」 속 마이페이지 대신 머리 오른쪽 로그아웃 앞에 사용자 이름(→ 마이페이지)을 보인다.
 function displayName(s){const m=s?.user?.user_metadata||{};const name=String(m.full_name||m.name||'').trim();if(name)return name.slice(0,20);return String(s?.user?.email||'').split('@')[0].slice(0,20)||'마이페이지'}
 function paintUser(s){
  const tools=document.querySelector('header .cgma-header-tools');if(!tools)return;
  let link=tools.querySelector('a.cgma-user-link');
  if(!link){link=document.createElement('a');link.className='nav-cta cgma-user-link';link.dataset.cgmaMypage='1';tools.prepend(link)}
  link.href=MY;link.textContent=displayName(s);link.title='마이페이지';link.setAttribute('aria-label',displayName(s)+' 마이페이지');
  for(const a of document.querySelectorAll('#cgmaMoreMenu a[data-home-section="member"],#cgmaMoreMenu a[href$="/my/"]'))a.hidden=true;
 }
 function paint(){
  const s=currentSession();
  if(!s)return;
  paintUser(s);
  for(const a of document.querySelectorAll('a[data-home-section="member"],.cgma-mobile-dock a.primary-dock')){
   if(a.dataset.cgmaMypage)continue;
   const dock=a.classList.contains('primary-dock');
   a.dataset.cgmaMypage='1';a.href=MY;a.removeAttribute('aria-current');
   if(dock){const mark=a.querySelector('span');a.replaceChildren(...(mark?[mark]:[]),document.createTextNode('마이'));a.setAttribute('aria-label','마이페이지')}
   else a.textContent='마이페이지';
  }
 }
 // 홈 화면 안 구획 전환(data-home-section)보다 먼저 받아 마이페이지로 이동한다.
 document.addEventListener('click',e=>{const a=e.target instanceof Element?e.target.closest('a[data-cgma-mypage]'):null;if(a)e.stopImmediatePropagation()},true);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',paint,{once:true});else paint();
 window.addEventListener('storage',e=>{if(!e.key||KEY.test(e.key))paint()});
 window.addEventListener('pageshow',paint);
})();
