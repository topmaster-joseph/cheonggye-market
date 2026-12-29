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
    // 2026-12-29 회장 지시: 끝난 총회는 신청 카드가 아니라 다른 지난 행사처럼 「종료」 목록의 한 줄로 자동 전환한다(종료 시각 기준, 한국시간).
    const now=new Date(Date.now()+9*3600e3).toISOString();
    const ended=Boolean(p?.date)&&now.slice(0,16)>=p.date+'T'+(/^\d{2}:\d{2}$/.test(p.end||'')?p.end:'24:00');
    if(ended){
      root.dispatchEvent(new CustomEvent('cgma-assembly-ended',{detail:{title:p.title||'제3회 청계면상인회 정기총회',apply_url:'/programs/assembly/2026/',displayStatus:'종료',phase:'past',readonly:true}}));
      return;
    }
    // 한 장의 카드(전체가 링크): 제목 · 일시·장소 · 안내·참가신청. 모바일에서도 줄바꿈이 어긋나지 않게 위아래로 쌓는다.
    const section=document.createElement('a');
    section.dataset.assemblyEntry='2026';
    if(p?.date){section.dataset.publicPhase=p.date>now.slice(0,10)?'soon':'now';}
    section.className='cgp-assembly';
    section.href=P.route('/programs/assembly/2026/');
    const tag=document.createElement('span');tag.className='cgp-assembly-tag';tag.textContent=p?'정기총회 · 참가신청 중':'임원 작업본(공개 전)';
    const name=document.createElement('strong');name.textContent=p?.title||'제3회 청계면상인회 정기총회';
    const when=document.createElement('small');when.textContent=p?(p.date?new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'short',timeZone:'Asia/Seoul'}).format(new Date(p.date+'T00:00:00+09:00')):'')+' '+p.start+'~'+p.end+(p.venue?' · '+p.venue+(p.venueConfirmed?'':'(예정)'):''):'공개 전 작업본입니다';
    const go=document.createElement('span');go.className='cgp-assembly-go';go.textContent=p?'안내·참가신청 →':'작업본 보기 →';
    section.append(tag,name,when,go);
    const title=root.querySelector('h1,h2');
    if(title)title.insertAdjacentElement('afterend',section);else root.prepend(section);
    root.dispatchEvent(new Event('cgma-assembly-ready'));
  }catch{/* The assembly must never appear publicly on an unavailable or unapproved response. */}
})();
