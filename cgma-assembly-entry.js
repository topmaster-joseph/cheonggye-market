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
    if(!result||(!result.published&&result.role!=='officer'&&!(result.role==='member'&&result.survey?.open)))return;
    if(root.querySelector('[data-assembly-entry]'))return;
    const p=result.published;
    const section=document.createElement('p');
    section.dataset.assemblyEntry='2026';
    const a=document.createElement('a');
    a.className='cgp-admin-link';
    a.href=P.route('/programs/assembly/2026/');
    a.textContent=p?'제3회 청계면상인회 정기총회 · 안내 및 참여':result.role==='officer'?'제3회 정기총회 · 임원 준비관리':'제3회 정기총회 · 개최 후보일(의견수렴중)';
    section.append(a);
    if(p){
      const span=document.createElement('span');
      span.textContent=' '+p.date+' · '+p.start+'~'+p.end;
      section.append(span);
    }
    const title=root.querySelector('h1,h2');
    if(title)title.insertAdjacentElement('afterend',section);else root.prepend(section);
  }catch{/* The assembly must never appear publicly on an unavailable or unapproved response. */}
})();
