// CGMA-SHORTS-2026: 영상 파일은 사이트에 두지 않고 상인회 구글 드라이브의 재생 화면을 누를 때만 불러온다.
(()=>{'use strict';
 const dialog=document.getElementById('shDialog'),frame=document.getElementById('shFrame'),title=document.getElementById('shDialogTitle'),open=document.getElementById('shOpen');
 const cards=[...document.querySelectorAll('.sh-card')],filters=[...document.querySelectorAll('[data-filter]')];
 filters.forEach(b=>b.addEventListener('click',()=>{
  filters.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  cards.forEach(c=>{c.hidden=b.dataset.filter!=='all'&&c.dataset.award!==b.dataset.filter});
 }));
 // 드라이브에서 공개로 바뀐 영상만 대표 이미지가 열린다. 열리면 재생 버튼을 켠다.
 document.querySelectorAll('[data-await-public]').forEach(b=>{
  const img=new Image();img.alt='';img.referrerPolicy='no-referrer';
  img.onload=()=>{if(img.naturalWidth<100)return;b.dataset.shape=img.naturalHeight>img.naturalWidth?'tall':'wide';b.replaceChildren(img);b.classList.remove('is-pending');b.disabled=false};
  img.src='https://drive.google.com/thumbnail?id='+encodeURIComponent(b.dataset.video)+'&sz=w640';
 });
 // 카카오톡 안의 브라우저에서는 드라이브 재생기가 "동영상을 로드할 수 없습니다"로 막힌다(2026-12-29).
 // 휴대폰 기본 브라우저로 같은 영상을 열고, 넘어가지 않을 때 쓸 버튼을 팝업에 남긴다.
 const inKakao=/KAKAOTALK/i.test(navigator.userAgent);
 const externalUrl=id=>'kakaotalk://web/openExternal?url='+encodeURIComponent(location.href.split('#')[0]+'#play='+id);
 const embed=(b,base)=>{
  const f=document.createElement('iframe');f.src=base+'/preview';f.title=b.dataset.title;f.allow='autoplay; fullscreen';f.allowFullscreen=true;
  frame.replaceChildren(f);
 };
 // 상인회 유튜브(일부 공개) 재생. 사이트 기본 정책이 no-referrer라 유튜브에는 출처를 따로 보내야 재생된다(오류 153 방지).
 const embedYoutube=b=>{
  const f=document.createElement('iframe');f.referrerPolicy='strict-origin-when-cross-origin';f.title=b.dataset.title;f.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';f.allowFullscreen=true;
  f.src='https://www.youtube.com/embed/'+encodeURIComponent(b.dataset.youtube)+'?autoplay=1&playsinline=1&rel=0';
  frame.replaceChildren(f);
 };
 const play=b=>{
  const yt=b.dataset.youtube,base='https://drive.google.com/file/d/'+encodeURIComponent(b.dataset.video);
  title.textContent=b.dataset.title;open.href=yt?'https://youtu.be/'+encodeURIComponent(yt):base+'/view';
  dialog.classList.toggle('tall',b.dataset.shape==='tall');
  if(yt){embedYoutube(b);if(!dialog.open)dialog.showModal();return}
  if(inKakao){
   const box=document.createElement('div'),p=document.createElement('p'),go=document.createElement('a'),here=document.createElement('button');
   box.className='sh-external';p.textContent='카카오톡 안에서는 영상이 재생되지 않을 수 있어 인터넷 브라우저로 엽니다.';
   go.className='sh-external-go';go.href=externalUrl(b.dataset.video);go.textContent='인터넷 브라우저에서 보기';
   here.type='button';here.textContent='여기서 재생해 보기';here.addEventListener('click',()=>embed(b,base));
   box.append(p,go,here);frame.replaceChildren(box);
  }else embed(b,base);
  if(!dialog.open)dialog.showModal();
  if(inKakao)location.href=externalUrl(b.dataset.video);
 };
 document.querySelectorAll('.sh-play').forEach(b=>b.addEventListener('click',()=>play(b)));
 document.getElementById('shClose').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 dialog.addEventListener('close',()=>frame.replaceChildren());
 // 에코디가 상인회 유튜브에 올린 영상이 있으면 그 주소로 바꾼다. 유튜브에서 실제로 볼 수 있을 때만(대표 이미지가 열릴 때만) 바꾸고, 아니면 드라이브로 남긴다.
 // data-import가 남은 작품은 새로 올라간 영상(전체 공개본)이 있으면 그 주소로 바꾼다.
 const useYoutube=async()=>{
  try{
   const res=await fetch('https://ekodi.kr/marketing-publish-api/v1/public/youtube-imports',{credentials:'omit'});if(!res.ok)return;
   for(const item of (await res.json()).items||[]){
    const id=item.status==='done'&&/^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(item.url||'')?.[1];
    const b=id&&[...document.querySelectorAll('.sh-play')].find(x=>x.dataset.import===item.key);if(!b||b.dataset.youtube===id)continue;
    const img=new Image();img.onload=()=>{if(img.naturalWidth>120)b.dataset.youtube=id};img.src='https://i.ytimg.com/vi/'+id+'/mqdefault.jpg';
   }
  }catch{}
 };
 if([...document.querySelectorAll('.sh-play')].some(b=>b.dataset.import))useYoutube();
 // 카카오톡에서 넘어온 주소(#play=영상)는 그 영상을 바로 연다. 등록된 영상만 연다.
 const wanted=/^#play=([\w-]+)$/.exec(location.hash);
 if(wanted){const b=[...document.querySelectorAll('.sh-play')].find(x=>x.dataset.video===wanted[1]);if(b&&(b.dataset.youtube||!inKakao))play(b)}
})();
