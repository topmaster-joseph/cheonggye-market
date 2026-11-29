(()=>{'use strict';
const P=window.CGMA_PROGRAMS, $=id=>document.getElementById(id), E=x=>P.esc(x), M=x=>Number(x).toLocaleString('ko-KR')+'원';
const labels={banner:'현수막',materials:'회의자료',refreshments:'다과',misc:'기타'};
let s=null,active='',busy=false,authenticated=false;
const options=(values,selected)=>values.map(v=>'<option value="'+E(v)+'" '+(v===selected?'selected':'')+'>'+E(v||'미정')+'</option>').join('');
const formData=f=>Object.fromEntries(new FormData(f));
const approved=()=>s?.published;
async function load(){
 $('content').textContent='';$('tabs').replaceChildren();
 try{await P.whenAuthReady();authenticated=Boolean(await P.currentUser());s=await P.rpc('cgma_assembly_2026_read',{}, {auth:authenticated});if(!s||!['officer','member','guest','anonymous','unverified'].includes(s.role))throw Error('invalid_response');$('message').textContent='';render();}
 catch{$('message').textContent='총회 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';$('content').textContent='현재 총회 서비스 연결을 확인할 수 없습니다.';}
}
async function save(action,p){
 if(busy)return;busy=true;const old=s;document.querySelectorAll('button').forEach(b=>b.disabled=true);
 try{const next=await P.rpc('cgma_assembly_2026_write',{p_action:action,p:{...p,revision:old.revision,publishedRevision:old.published?.revision}},{auth:true});if(!next?.role)throw Error('invalid_response');s=next;render();$('message').textContent='저장했습니다.';}
 catch{$('message').textContent='저장하지 못했습니다. 권한, 공개 상태, 최신 버전을 확인 후 다시 시도해 주세요.';}
 finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false);}
}
function publicPanel(){const p=approved();return p?'<h2>총회 안내</h2><p>'+E(p.date)+' · '+E(p.start)+'~'+E(p.end)+'</p><p>'+E(p.venue)+' · '+E(p.audience)+'</p><p>실제 참석자 '+E(p.gift)+' 1만원 · 식사 없음</p><ol>'+p.agenda.map(v=>'<li>'+E(v)+'</li>').join('')+'</ol><small>공개본 '+E(p.revision)+'</small>':'<h2>총회 안내</h2><p>확정된 계획이 아직 공개되지 않았습니다.</p>';}
function plan(){const d=s.draft;return '<h2>기본계획 · 임원 협의</h2><form id="plan"><div class="fields"><label>개최일<select name="date">'+options(['','2026-12-17','2026-12-18'],d.date)+'</select></label><label>상품권<select name="gift">'+options(['','청계패스','온누리상품권'],d.gift)+'</select></label><label>장소<input name="venue" maxlength="100" required value="'+E(d.venue)+'"></label><label>예상인원<input name="count" type="number" min="1" max="500" required value="'+E(d.count)+'"></label></div><label><input type="checkbox" name="venueConfirmed" '+(d.venueConfirmed?'checked':'')+'> 장소 확인 완료</label><button class="primary">초안 저장</button></form><p>15:00~16:00 · 60분</p>';}
function budget(){const d=s.draft;return '<h2>예산관리</h2><p>상품권 '+M(d.count*10000)+' · 식사비 0원</p><form id="budget"><div class="fields">'+Object.entries(d.budget).map(([k,v])=>'<label>'+labels[k]+'<input name="'+k+'" type="number" min="0" max="10000000" required value="'+E(v)+'"></label>').join('')+'</div><p>총 예산 '+M(d.count*10000+Object.values(d.budget).reduce((a,b)=>a+b,0))+'</p><button class="primary">예산 저장</button></form>';}
function opinion(){return '<h2>의견 제안</h2><form id="op"><label>구분<select name="topic">'+options(['개최일','장소','상품권','사업·안건','기타'])+'</select></label><label>의견<textarea name="text" required maxlength="1000"></textarea></label><button class="primary">의견 등록</button></form>';}
function reviews(){return '<h2>의견 및 반영 결과</h2>'+ (s.opinions.length?s.opinions.map(o=>'<article><strong>'+E(o.topic)+' · '+E(o.status)+'</strong><pre>'+E(o.text)+'</pre>'+(s.role==='officer'&&o.status!=='반영 완료'?'<form class="review" data-id="'+E(o.id)+'"><label>처리<select name="status">'+options(['검토 중','반영 예정','미반영'],o.status)+'</select></label><label>답변<textarea name="reply" maxlength="1000">'+E(o.reply)+'</textarea></label>'+(o.source==='member'?'<label><input type="checkbox" name="share"> 작성 회원에게 답변 공유</label>':'')+'<button>검토 저장</button></form>': '<p>'+E(o.reply||'')+'</p>')+(o.reflectedRevision?'<small>반영 공개본 '+E(o.reflectedRevision)+'</small>':'')+'</article>').join(''):'<p>등록 의견 없음</p>');}
function ownAttendance(){const a=s.role==='officer'?s.ownAttendance:s.attendance;return '<h2>참석 신청</h2><p>'+E(a?.choice||'미신청')+(a?.present?' · 출석 확인':'')+(a?.paid?' · 지급 기록 완료':'')+'</p><form id="rsvp"><label>참석 여부<select name="choice">'+options(['참석','불참'],a?.choice)+'</select></label><button class="primary">신청 저장</button></form>';}
function attendance(){return '<h2>참석 및 상품권 관리</h2>'+Object.entries(s.attendance).map(([person,a])=>'<article><small>회원 식별키 '+E(person)+'</small><p>'+E(a.choice)+' · '+(a.approved?'승인':'승인 대기')+' · '+(a.present?'출석':'미출석')+' · '+(a.paid?'지급 기록 완료':'미지급')+'</p><div class="actions">'+(a.choice==='참석'&&!a.approved?'<button data-action="approve_guest" data-person="'+E(person)+'">관계자 승인</button>':'')+(a.choice==='참석'&&a.approved&&!a.present?'<button data-action="checkin" data-person="'+E(person)+'">출석 확인</button>':'')+(a.present&&!a.paid?'<button data-action="gift_record" data-person="'+E(person)+'">1만원 지급 기록</button>':'')+'</div></article>').join('')+'<small>실제 상품권 구매·발행 기능이 아닙니다.</small>';}
function publish(){return '<h2>공개관리</h2><p>초안 작성자와 다른 확인된 임원이 승인해야 합니다.</p>'+s.opinions.filter(o=>o.status==='반영 예정'&&o.reply).map(o=>'<label><input type="checkbox" class="reflect" value="'+E(o.id)+'"> '+E(o.topic)+' · '+E(o.text)+'</label>').join('')+'<div class="actions"><button id="publish">공개 승인</button><button id="withdraw">공개 취소</button></div><hr>'+publicPanel();}
function render(){const officer=s.role==='officer';$('account').replaceChildren();const status=document.createElement('small');status.textContent=officer?'임원':s.role==='member'?'정회원':s.role==='guest'?'상권 관계자':s.role==='unverified'?'통합 신원 확인 필요':'로그인 전';$('account').append(status);
 if(!authenticated){const a=document.createElement('a');a.className='action';a.href=P.loginUrl();a.textContent='에코디 통합 로그인';$('account').append(a);}
 else{const b=document.createElement('button');b.textContent='로그아웃';b.onclick=async()=>{try{await P.signOut();location.reload()}catch{$('message').textContent='로그아웃 실패'}};$('account').append(b);}
 const sections=officer?{'기본계획':plan,'예산관리':budget,'의견수렴':()=>opinion()+reviews(),'참석관리':attendance,...(approved()?{'내 참석신청':ownAttendance}:{}),'공개관리':publish,'회의자료':()=>'<h2>회의자료</h2><p>공통 문서 모듈 연동 전입니다.</p>'}: {'총회안내':publicPanel,...(approved()&&['member','guest'].includes(s.role)?{'참석신청':ownAttendance}:{}),...(s.role==='member'?{'내 의견':()=> (approved()?opinion():'')+reviews()}:{}),'총회결과':()=>'<h2>총회결과</h2><p>승인된 회의록이 아직 없습니다.</p>'};
 if(!sections[active]){const requested=new URL(location.href).searchParams.get('tab');active=sections[requested]?requested:Object.keys(sections)[0];}$('tabs').replaceChildren();for(const name of Object.keys(sections)){const b=document.createElement('button');b.textContent=name;b.setAttribute('aria-pressed',String(active===name));b.onclick=()=>{active=name;const u=new URL(location.href);u.searchParams.set('tab',name);history.replaceState(history.state,'',u);render()};$('tabs').append(b);}
 $('content').innerHTML=sections[active]();
 const bind=(id,fn)=>{const f=$(id);if(f)f.onsubmit=e=>{e.preventDefault();fn(formData(f));}};
 bind('plan',v=>save('draft',{...s.draft,...v,count:Number(v.count),venueConfirmed:v.venueConfirmed==='on'}));
 bind('budget',v=>save('draft',{...s.draft,budget:Object.fromEntries(Object.keys(labels).map(k=>[k,Number(v[k])]))}));
 bind('op',v=>save('submit',v));bind('rsvp',v=>save('rsvp',v));
 document.querySelectorAll('.review').forEach(f=>f.onsubmit=e=>{e.preventDefault();const v=formData(f);save('review',{...v,id:Number(f.dataset.id),share:v.share==='on'})});
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{if(confirm('이 기록을 저장하시겠습니까?'))save(b.dataset.action,{person:b.dataset.person,gift:s.published?.gift,amount:10000})});
 if($('publish'))$('publish').onclick=()=>{if(confirm('확정 계획을 회원에게 공개하시겠습니까?'))save('publish',{confirm:true,reflectIds:[...document.querySelectorAll('.reflect:checked')].map(x=>Number(x.value))})};
 if($('withdraw'))$('withdraw').onclick=()=>{if(confirm('공개 계획을 취소하시겠습니까?'))save('withdraw',{confirm:true})};
}
load();
})();