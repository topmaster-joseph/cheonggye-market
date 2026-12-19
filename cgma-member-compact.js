(()=>{'use strict';
const bar=document.getElementById('memberCompactTabs');
if(!bar)return;
const definitions=[['accessCard','정회원 신청'],['memberApprovedCard','승인 상태'],['claimsCard','승인 상태'],['storeCard','내 가게'],['serviceCard','회원 서비스'],['accountingCard','수입·지출']];
// 2026-12-20 회장 지시: 마이페이지 안(프레임 ?embed=my)에서는 위 마이페이지 버튼이 곧 메뉴 — 안쪽 탭 줄 없이 고른 화면 하나만.
let framed=false;try{framed=window.top!==window.self}catch{framed=true}
const params=new URLSearchParams(location.search);
const EMBED=framed&&params.get('embed')==='my';
const WANT_ACCOUNTING=params.get('tab')==='accounting'||location.hash==='#accounting';
const panels=definitions.map(([id,label])=>({id,label,node:document.getElementById(id)})).filter(p=>p.node);
let selected='',manual=false;
function render(){
 const available=panels.filter(p=>!p.node.classList.contains('hide')&&!p.node.hidden);
 if(EMBED){
  selected=(WANT_ACCOUNTING?available.find(p=>p.id==='accountingCard'):available.find(p=>p.id!=='accountingCard'))?.id||available[0]?.id||'';
  for(const p of panels)p.node.dataset.memberTabInactive=String(p.id!==selected);
  bar.hidden=true;bar.replaceChildren();delete bar.dataset.signature;return;
 }
 if(!available.some(p=>p.id===selected)||!manual){selected=available.find(p=>p.id==='storeCard')?.id||available[0]?.id||'';}
 for(const p of panels){p.node.dataset.memberTabInactive=String(p.id!==selected&&available.includes(p));}
 bar.hidden=available.length<2;
 const signature=available.map(p=>p.id).join(',')+'|'+selected;
 if(bar.dataset.signature===signature)return;
 bar.dataset.signature=signature;bar.replaceChildren();
 bar.setAttribute('role','tablist');
 available.forEach((p,i)=>{
  const b=document.createElement('button');b.type='button';b.textContent=p.label;b.id='member-tab-'+p.id;b.setAttribute('role','tab');b.setAttribute('aria-controls',p.id);b.setAttribute('aria-selected',String(p.id===selected));b.tabIndex=p.id===selected?0:-1;
  p.node.setAttribute('role','tabpanel');p.node.setAttribute('aria-labelledby',b.id);
  const choose=id=>{selected=id;manual=true;render();document.getElementById('member-tab-'+id)?.focus();};
  b.addEventListener('click',()=>choose(p.id));
  b.addEventListener('keydown',e=>{let next;if(e.key==='ArrowRight')next=(i+1)%available.length;else if(e.key==='ArrowLeft')next=(i+available.length-1)%available.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=available.length-1;else return;e.preventDefault();choose(available[next].id);});
  bar.append(b);
 });
}
const observer=new MutationObserver(render);for(const p of panels)observer.observe(p.node,{attributes:true,attributeFilter:['class','hidden']});
render();
})();