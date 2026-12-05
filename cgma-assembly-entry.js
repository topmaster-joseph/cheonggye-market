/* Total meeting entry uses the existing shared auth and the approved assembly snapshot.
 * No draft metadata is written into public markup. */
(async()=>{
  'use strict';
  const P=window.CGMA_PROGRAMS;
  const root=document.querySelector('#programsHub, #cgmaProgramsStrip');
  if(!P||!root)return;
  try{
    await P.whenAuthReady();
    const auth=Boolean(await P.currentUser());
    const result=await P.rpc('cgma_assembly_2026_read',{}, {auth});
    if(!result||(!result.published&&result.role!=='officer'))return;
    if(root.querySelector('[data-assembly-entry]'))return;
    const p=result.published;
    // 한 장의 카드(전체가 링크): 제목 · 일시·장소 · 안내·참가신청. 모바일에서도 줄바꿈이 어긋나지 않게 위아래로 쌓는다.
    const section=document.createElement('a');
    section.dataset.assemblyEntry='2026';
    section.className='cgp-assembly';
    // 총회 당일(또는 임원이 생중계를 시작한 때)에는 카드가 생중계·진행순서로 바로 안내한다.
    const kst=new Date(Date.now()+9*36e5).toISOString().slice(0,10);
    const live=result.live||{};
    const onAir=Boolean(p)&&(live.status==='live'||(kst===p.date&&live.status!=='ended'));
    const ended=Boolean(p)&&(live.status==='ended'||kst>p.date);
    section.href=P.route('/programs/assembly/2026/')+(onAir?'?tab='+encodeURIComponent('당일 진행'):'');
    if(onAir)section.classList.add('is-live');
    const tag=document.createElement('span');tag.className='cgp-assembly-tag';tag.textContent=!p?'임원 작업본(공개 전)':onAir?(live.status==='live'?'● 지금 생중계 중':'오늘 정기총회 · 생중계'):ended?'정기총회 · 마침':'정기총회 · 참가신청 중';
    const name=document.createElement('strong');name.textContent='제3회 청계면상인회 정기총회';
    const when=document.createElement('small');when.textContent=p?'12월 17일(목) '+p.start+'~'+p.end+(p.venue?' · '+p.venue+(p.venueConfirmed?'':'(예정)'):''):'공개 전 작업본입니다';
    const go=document.createElement('span');go.className='cgp-assembly-go';go.textContent=!p?'작업본 보기 →':onAir?'생중계·진행순서 →':ended?'총회 안내 보기 →':'안내·참가신청 →';
    section.append(tag,name,when,go);
    const title=root.querySelector('h1,h2');
    if(title)title.insertAdjacentElement('afterend',section);else root.prepend(section);
  }catch{/* The assembly must never appear publicly on an unavailable or unapproved response. */}
})();
