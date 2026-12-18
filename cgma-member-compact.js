(()=>{'use strict';
const bar=document.getElementById('memberCompactTabs');
if(!bar)return;
const definitions=[['accessCard','정회원 신청'],['claimsCard','승인 상태'],['storeCard','내 가게'],['serviceCard','회원 서비스'],['accountingCard','수입·지출']];
const panels=definitions.map(([id,label])=>({id,label,node:document.getElementById(id)})).filter(p=>p.node);
let selected='',manual=false;
function render(){
 const available=panels.filter(p=>!p.node.classList.contains('hide')&&!p.node.hidden);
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