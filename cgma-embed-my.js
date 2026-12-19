// 2026-12-19 회장 결정: 상인회 마이페이지(/my/, 에코디)의 첫 탭은 이 회원 화면 본문을 같은 출처 프레임(?embed=my)으로 보인다.
// 프레임 안에서는 상인회 머리·바닥·하단 메뉴와 겹치는 계정 버튼을 숨기고, 화면 밖으로 가는 링크는 바깥 창에서 연다.
(()=>{'use strict';
 let framed=false;try{framed=window.top!==window.self}catch{framed=true}
 if(!framed||new URLSearchParams(location.search).get('embed')!=='my')return;
 document.documentElement.classList.add('cgma-embed-my');
 document.addEventListener('click',e=>{
  const a=e.target instanceof Element?e.target.closest('a[href]'):null;if(!a||a.target||e.defaultPrevented)return;
  const href=a.getAttribute('href')||'';if(!href||href.startsWith('#')||href.startsWith('javascript:'))return;
  let u;try{u=new URL(href,location.href)}catch{return}
  if(u.origin===location.origin&&u.pathname===location.pathname&&u.search===location.search)return;
  a.target='_top';
 },true);
})();
