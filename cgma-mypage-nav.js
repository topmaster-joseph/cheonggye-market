// 2026-12-19 회장 결정: 로그인한 사람에게 상인회 머리의 「회원·가입」과 하단 「회원」은 「마이페이지」(/my/)로 보인다.
// 표시용일 뿐 — 마이페이지와 각 화면은 서버에서 권한을 다시 확인한다. 로그인 전에는 그대로 가입 화면으로 간다.
(()=>{'use strict';
 const KEY=/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;
 const MY=location.hostname==='cgma.or.kr'||location.hostname==='www.cgma.or.kr'?'/my/':'/cgma/my/';
 function signedIn(){try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i)||'';if(!KEY.test(k))continue;const raw=JSON.parse(localStorage.getItem(k)||'null');const s=raw?.currentSession||raw?.session||raw;if(s?.access_token||s?.refresh_token)return true}}catch{}return false}
 function paint(){
  if(!signedIn())return;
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
