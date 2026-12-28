// CGMA-SHORTS-2026: 영상 파일은 사이트에 두지 않고 상인회 구글 드라이브의 재생 화면을 누를 때만 불러온다.
(()=>{'use strict';
 const dialog=document.getElementById('shDialog'),frame=document.getElementById('shFrame'),title=document.getElementById('shDialogTitle'),open=document.getElementById('shOpen');
 const cards=[...document.querySelectorAll('.sh-card')],filters=[...document.querySelectorAll('[data-filter]')];
 filters.forEach(b=>b.addEventListener('click',()=>{
  filters.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  cards.forEach(c=>{c.hidden=b.dataset.filter!=='all'&&c.dataset.award!==b.dataset.filter});
 }));
 document.querySelectorAll('.sh-play').forEach(b=>b.addEventListener('click',()=>{
  const base='https://drive.google.com/file/d/'+encodeURIComponent(b.dataset.video);
  title.textContent=b.dataset.title;open.href=base+'/view';
  dialog.classList.toggle('tall',b.dataset.shape==='tall');
  const f=document.createElement('iframe');f.src=base+'/preview';f.title=b.dataset.title;f.allow='autoplay; fullscreen';f.allowFullscreen=true;
  frame.replaceChildren(f);dialog.showModal();
 }));
 document.getElementById('shClose').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 dialog.addEventListener('close',()=>frame.replaceChildren());
})();
