(()=>{'use strict';
// 2026 제3회 정기총회 — 기본계획 · 회의안건 · 경과보고 · 예산안 · 참여신청 (+ 임원: 참석관리, 공개관리)
const P=window.CGMA_PROGRAMS, $=id=>document.getElementById(id), E=x=>P.esc(x);
const won=x=>Number(x||0).toLocaleString('ko-KR')+'원';
const DAY='2026년 12월 17일(목)';
const GIFT='쓰레기봉투 50L 1묶음';
let s=null,active='',busy=false,authenticated=false,roster=null,rosterBusy=false,reviewAllowed=false,reviewQueue=null,reviewBusy=false,materials=null,materialsBusy=false;
const rosterEnabled=()=>s?.rosterParticipationVersion===1;
const rosterPaused=()=>s?.rosterParticipationPaused===true;
const signupTab='참여신청';
const signupRequested=value=>value==='참가신청'?signupTab:value==='예산안'?'총회예산안':value==='기본개요'?'기본계획':value;
const officer=()=>s?.role==='officer';
const chair=()=>officer()&&s.chair===true;
// Officers work on the draft; everyone else only ever sees the chair-approved publication.
const plan=()=>officer()?s.draft:s.published;
const agendaPlan=()=>officer()?s.draft:(['agenda_only','released'].includes(materials?.status)&&materials.publishedRevision===s.published?.revision?{agenda:materials.agenda}:null);
const materialsPlan=()=>officer()?s.draft:(s.materialsAvailable===true&&materials?.status==='released'&&materials.publishedRevision===s.published?.revision?materials.materials:null);

async function load(){
 $('content').textContent='';$('tabs').replaceChildren();
 try{
  await P.whenAuthReady();authenticated=Boolean(await P.currentUser());
  s=await P.rpc('cgma_assembly_2026_read',{},{auth:authenticated});
  if(!s||!['officer','member','guest','anonymous','unverified'].includes(s.role))throw Error('invalid_response');
  reviewAllowed=authenticated&&rosterEnabled()&&typeof P.rosterReviewAuthority==='function'&&await P.rosterReviewAuthority();
  $('message').textContent='';render();
 }catch{
  $('message').textContent='총회 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  $('content').textContent='현재 총회 서비스 연결을 확인할 수 없습니다.';
 }
}
async function save(action,p,done){
 if(busy)return;busy=true;const old=s;document.querySelectorAll('#content button').forEach(b=>b.disabled=true);
 try{
  const next=action==='rsvp_verified'
   ? (await P.verifiedRsvp({...p,publishedRevision:old.published?.revision}),await P.rpc('cgma_assembly_2026_read',{},{auth:true}))
   : await P.rpc('cgma_assembly_2026_write',{p_action:action,p:{...p,revision:old.revision,publishedRevision:old.published?.revision}},{auth:true});
  if(!next?.role)throw Error('invalid_response');s=next;if(action==='rsvp_verified'){special=null;specialStores=null;specialOpen=false;}render();$('message').textContent=done||'저장했습니다.';
 }catch(e){$('message').textContent=({store_already_registered:'이미 해당 상가의 참여신청이 있습니다. 임원에게 확인해 주세요.',verification_required:'정회원 확인 상태가 변경되었습니다. 다시 확인해 주세요.',stale_revision:'공개 계획이 변경되었습니다. 새로고침 후 다시 신청해 주세요.',attendance_locked:'이미 출석 또는 기념품 기록이 있어 신청을 수정할 수 없습니다.',invalid_input:'신청정보를 확인해 주세요.',identity_required:'통합 로그인 신원을 다시 확인해 주세요.',pending_proxy_request:'대리 참여 확인 요청이 있습니다. 본인 참여로 변경하려면 해당 요청을 먼저 취소해 주세요.',special_request_store_mismatch:'당일 가입 요청 상가와 확인된 회원 상가가 다릅니다. 담당 임원에게 확인해 주세요.',application_closed:'정기총회 신청이 마감되었습니다.',membership_fees_unconfirmed:'가입비와 연회비의 실제 납부 확인이 필요합니다.',membership_approval_required:'관리자의 정회원 계정 승인 확인이 필요합니다.'})[e?.code]||'저장하지 못했습니다. 로그인 권한과 최신 상태를 확인한 뒤 다시 시도해 주세요.';}
 finally{busy=false;document.querySelectorAll('#content button').forEach(b=>b.disabled=false);}
}
const notPublished='<p class="notice">총회 계획을 회장 승인 후 공개합니다. 공개되면 이곳에서 확인할 수 있습니다.</p>';
const draftBadge=()=>officer()?'<p class="badge">'+(s.published?'임원 화면 · 공개본 '+E(s.published.revision)+' 기준 작업본':'임원 화면 · 아직 공개 전 작업본')+'</p>':'';
const venueText=d=>E(d.venue)+(d.venueConfirmed?'':' (예정)');

function basicPlan(){const d=plan();if(!d)return '<h2>기본계획</h2>'+notPublished;
 const rows=[['행사명',E(d.title)],...(officer()?[['주제',E(d.theme||'함께 성장하는 상권, 함께 만들어가는 청계')]]:[]),['일시',DAY+' 오후 3시~4시 (15:00~16:00, 60분)'],['장소',venueText(d)],...(officer()?[['참석 대상',E(d.audience)],['예상 인원',E(d.count)+'명']]:[]),['참석 기념품','실제 참석자 1인 '+E(d.gift)],['식사',E(d.meal||'식사 제공 없음')],...(officer()?[['예산',won(d.budgetTotal)+' (총회예산안 탭 참고)']]:[]),['참여 신청','통합 로그인 후 「참여신청」 탭에서 신청']];
 let html='<h2>기본계획</h2>'+draftBadge()+'<dl class="plan">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
 if(officer())html+='<details class="edit"><summary>기본계획 수정</summary><form id="planForm"><div class="fields">'
  +'<label>장소<input name="venue" maxlength="100" required value="'+E(s.draft.venue)+'"></label>'
  +'<label>예상 인원<input name="count" type="number" min="1" max="500" required value="'+E(s.draft.count)+'"></label>'
  +'</div>'
  +'<label class="check"><input type="checkbox" name="venueConfirmed" '+(s.draft.venueConfirmed?'checked':'')+'> 장소 확정(체크하면 「예정」 표시가 사라집니다)</label>'
  +'<p class="hint">일시는 '+DAY+' 15:00~16:00로 확정되어 수정할 수 없습니다.</p><button class="primary">작업본 저장</button></form></details>';
 return html;
}
function agendaTab(){const d=agendaPlan();if(!d)return '<h2>회의안건</h2>'+materialsNotice(true);
 let html='<h2>회의안건</h2>'+draftBadge()+'<p class="hint">'+DAY+' 15:00~16:00 · 의결은 총회 당일 현장에서 진행합니다.</p><ol class="agenda">'
  +(d.agenda||[]).map(a=>typeof a==='string'?'<li><strong>'+E(a)+'</strong></li>':'<li><div class="agenda-head"><span class="time">'+E(a.time)+'</span><span class="kind kind-'+(a.kind==='심의·의결'?'vote':a.kind==='보고'?'report':'run')+'">'+E(a.kind)+'</span></div><strong>'+E(a.title)+'</strong>'+(a.detail?'<p>'+E(a.detail)+'</p>':'')+'</li>').join('')+'</ol>';
 if(officer())html+='<details class="edit"><summary>회의안건 수정</summary><form id="agendaForm"><p class="hint">한 줄에 한 안건: 시간 | 구분(진행·보고·심의·의결) | 안건명 | 설명</p><textarea name="agenda" rows="9" required>'
  +E((s.draft.agenda||[]).filter(a=>typeof a==='object').map(a=>[a.time,a.kind,a.title,a.detail].join(' | ')).join('\n'))+'</textarea><button class="primary">작업본 저장</button></form></details>';
 return html;
}
function materialsNotice(agenda=false){
 if(!s.published)return notPublished;
 if(!authenticated)return '<p>정회원 로그인 후 확인할 수 있습니다.</p><a class="action" href="'+E(P.loginUrl({selectProvider:true}))+'">통합 로그인</a>';
 if(!agenda&&s.materialsAvailable!==true)return '<p class="notice">12월 17일 오후 3시 이후 회장 별도 승인으로 공개합니다. 총회 후에도 정회원만 열람할 수 있습니다.</p><button id="materialsRefresh">공개 상태 확인</button>';
 if(!materials)return '<p role="status">자료 열람 권한을 확인하고 있습니다.</p>';
 return '<p class="notice">정회원 확인 또는 자료 공개 상태를 확인해 주세요.</p><button id="materialsRefresh">다시 확인</button>';
}
async function refreshMaterials(refreshPlan=false){
 if(materialsBusy||officer())return;materialsBusy=true;materials=null;
 try{
  if(refreshPlan)s=await P.rpc('cgma_assembly_2026_read',{},{auth:authenticated});
  if(authenticated&&s.published&&typeof P.assemblyMaterials==='function'){
    const result=await P.assemblyMaterials();
    materials=['agenda_only','released'].includes(result.status)&&result.publishedRevision!==s.published?.revision?{status:'withheld'}:result;
  }else materials={status:'withheld'};
 }catch{materials={status:'unavailable'};}
 finally{materialsBusy=false;render();}
}
async function publishMaterials(){
 if(busy||!chair()||s.materialsDue!==true||!s.published)return;
 busy=true;
 try{
  const result=await P.rpc('cgma_assembly_materials_publish',{p_revision:s.published.revision,p_confirm:true},{auth:true});
  if(result?.ok!==true)throw Error('not confirmed');
  s=await P.rpc('cgma_assembly_2026_read',{},{auth:true});
  render();$('message').textContent='별도 자료 공개를 승인했습니다.';
 }catch{$('message').textContent='자료 공개를 승인하지 못했습니다. 회장 계정과 공개 시간을 확인해 주세요.';}
 finally{busy=false;}
}
function progressTab(){const d=materialsPlan();if(!d)return '<h2>경과보고</h2>'+materialsNotice();
 const items=d.progress||[];
 let html='<h2>지난 1년간 경과보고</h2>'+draftBadge()+'<p class="hint">2025년 12월 ~ 2026년 11월 · 회의안건 3번 순서에서 보고합니다.</p>'
  +(items.length?'<ol class="progress">'+items.map(x=>{const todo=/확인필요/.test(x.detail||'');return '<li'+(todo?' class="todo"':'')+'><span class="period">'+E(x.period)+'</span><div><strong>'+E(x.title)+'</strong>'+(x.detail?'<p>'+E(x.detail)+'</p>':'')+'</div></li>';}).join('')+'</ol>':'<p>등록된 경과가 없습니다.</p>');
 if(officer())html+='<details class="edit"><summary>경과보고 수정</summary><form id="progressForm"><p class="hint">한 줄에 한 활동: 시기 | 활동명 | 내용</p><textarea name="progress" rows="10" required>'
  +E(items.map(x=>[x.period,x.title,x.detail].join(' | ')).join('\n'))+'</textarea><button class="primary">작업본 저장</button></form></details>';
 return html;
}
function budgetTab(){const d=materialsPlan();if(!d)return '<h2>총회예산안</h2>'+materialsNotice();
 const lines=d.budgetLines||[];
 let html='<h2>총회예산안</h2>'+draftBadge()+'<div class="table-wrap"><table class="budget"><thead><tr><th scope="col">항목</th><th scope="col">산출 근거</th><th scope="col">수량</th><th scope="col">단가</th><th scope="col">금액</th></tr></thead><tbody>'
  +lines.map(l=>'<tr><th scope="row">'+E(l.item)+'</th><td>'+E(l.basis)+'</td><td class="num">'+Number(l.qty).toLocaleString('ko-KR')+'</td><td class="num">'+won(l.unit)+'</td><td class="num">'+won(l.amount)+'</td><td class="calc">'+Number(l.qty).toLocaleString('ko-KR')+' × '+won(l.unit)+'</td></tr>').join('')
  +'</tbody><tfoot><tr><th scope="row" colspan="4">합계</th><td class="num"><strong>'+won(d.budgetTotal)+'</strong></td></tr></tfoot></table></div>'
  +'<ul class="budget-notes"><li>기념품(쓰레기봉투 50L 1묶음)은 실제 참석자에게만 전달하며, 미참석 인원분은 구매하지 않습니다.</li><li>1묶음 매수와 단가는 구매 시 확인합니다(확인필요).</li><li>식사는 제공하지 않습니다.</li><li>집행 내역은 상인회 회계 기준에 따라 정리합니다.</li></ul>';
 if(officer())html+='<details class="edit"><summary>예산안 수정</summary><form id="budgetForm"><p class="hint">한 줄에 한 항목: 항목 | 산출 근거 | 수량 | 단가(원). 금액과 합계는 자동 계산됩니다.</p><textarea name="lines" rows="7" required>'
  +E((s.draft.budgetLines||[]).map(l=>[l.item,l.basis,l.qty,l.unit].join(' | ')).join('\n'))+'</textarea><button class="primary">작업본 저장</button></form></details>';
 return html;
}
const participantNotice='<p class="hint">1인 1상가 원칙으로 참여합니다. 정회원의 위임을 받은 대리인도 참여할 수 있으며, 비회원은 총회 당일 정회원 가입 완료 후 참여할 수 있습니다.</p>';
function rosterSignup(a){
 const head='<h3>정회원 확인</h3>';
 if(!roster)return head+'<p role="status">회원정보를 확인하고 있습니다.</p>';
 if(roster.status==='identity_required')return head+'<p>통합 신원을 다시 확인해 주세요.</p><a class="action" href="'+E(P.loginUrl({selectProvider:true}))+'">통합 로그인</a>';
 if(roster.status==='unavailable')return head+'<p role="status">정회원 확인 서비스에 연결하지 못했습니다. 기존 신청 내역은 유지됩니다.</p><button id="rosterRefresh" type="button">다시 확인</button>';
 if(roster.status==='review_pending')return head+'<p class="status">정회원 연결 확인 대기 중입니다. 임원의 본인 확인이 완료되면 등록정보가 자동입력됩니다.</p><button id="rosterRefresh" type="button">확인 상태 새로고침</button>';
 if(roster.status!=='confirmed'){
  return head+'<form id="rosterClaim"><p class="hint">기존 정회원 명부와 본인 정보를 확인합니다. 입력한 정보는 정회원 확인에만 사용하며, 임원 확인 전에 타인의 정보가 표시되지 않습니다.</p>'
   +'<div class="fields"><label>상호<input name="store" maxlength="160" required autocomplete="organization"></label>'
   +'<label>대표자 성명<input name="name" maxlength="100" required autocomplete="name"></label>'
   +'<label>연락처<input type="tel" name="phone" maxlength="24" required autocomplete="tel"></label></div>'
   +'<label class="check"><input type="checkbox" required name="consent"> 정회원 확인을 위한 정보 이용에 동의합니다.</label>'
   +'<button class="primary">정회원 확인 요청</button></form><p><a href="'+E(P.route('/member/'))+'">정회원 가입 안내</a> · 위임 대리인과 당일 가입 예정자는 담당 임원에게 확인을 요청해 주세요.</p>';
 }
 const p=roster.profile;
 if(!p||a?.present)return head+'<p class="status">정회원 확인 완료</p>';
 return head+'<p class="status">정회원 확인 완료 · 등록정보를 자동으로 입력했습니다.</p>'
  +'<form id="verifiedRsvp" class="rsvp"><div class="fields"><label>상호<input name="store" readonly value="'+E(p.store)+'"></label>'
  +'<label>성명<input name="name" maxlength="100" required autocomplete="name" value="'+E(a?.name||p.name)+'"></label>'
  +'<label>연락처<input type="tel" name="phone" maxlength="24" required autocomplete="tel" value="'+E(a?.phone||p.phone)+'"></label></div>'
  +'<label class="choice"><input type="radio" name="choice" value="참석" required '+(a?.choice==='참석'?'checked':'')+'> 참여합니다 (정회원 본인)</label>'
  +'<label class="choice"><input type="radio" name="choice" value="불참" '+(a?.choice==='불참'?'checked':'')+'> 참여하기 어렵습니다</label>'
  +'<button class="primary">'+(a?'참여신청 변경':'참여신청')+'</button></form>'
  +'<p class="hint">신청정보 수정은 회원 명부의 원본을 변경하지 않습니다. 위임 참여와 당일 가입은 담당 임원 확인이 필요합니다.</p>';
}
async function refreshRoster(input){
 if(!rosterEnabled()||!authenticated||rosterBusy)return;
 rosterBusy=true;
 if(input===undefined){roster=null;render();}
 else if($('rosterClaim'))$('rosterClaim').querySelector('button').disabled=true;
 try{
  const result=await P.rosterSelf(input);
  if(input!==undefined){
   if(result.status==='review_pending')roster={status:'review_pending'};
   else if(result.status==='already_linked')roster=await P.rosterSelf();
   else $('message').textContent=result.status==='retry_later'?'확인 요청 횟수를 초과했습니다. 잠시 후 다시 시도해 주세요.':'확인 요청을 저장하지 못했습니다. 입력정보를 확인해 주세요.';
  }else roster=result;
 }catch{roster={status:'unavailable'};}
 finally{rosterBusy=false;render();}
}

// Special participation requests are separate from confirmed attendance.
let specialOpen=false,special=null,specialStores=null,specialBusy=false,specialQueue=null,specialQueueLoading=false,specialQueueError=false;
const specialType=k=>k==='proxy'?'위임 대리 참여':'신규 정회원 가입신청';
function specialPanel(a){
 if(a?.choice==='참석')return '';
 const head='<h3>대리 참여 · 당일 가입 예정</h3><p class="hint">정회원의 위임 또는 당일 정회원 가입 완료를 임원이 확인한 후 참여할 수 있습니다. 확인 요청은 참석 확정이나 회원 자격 부여가 아닙니다.</p>';
 if(!specialOpen)return head+'<button id="specialOpen" type="button">대리 참여·당일 가입 확인 요청</button>';
 if(!special||!specialStores)return head+'<p>확인 요청 정보를 불러오고 있습니다.</p>';
 if(special.status==='unavailable')return head+'<p class="notice">확인 요청 서비스 연결을 확인해 주세요.</p><button id="specialOpen" type="button">다시 확인</button>';
 if(special.kind==='same_day_member'&&['pending','completed'].includes(special.status))return head+'<div class="notice"><strong>신규신청자</strong><p>가입비 50,000원: '+(special.joiningFeeConfirmed?'확인 완료':'미확인')+' · 2027년도 연회비 60,000원: '+(special.annualFeeConfirmed?'확인 완료':'미확인')+'</p><p>가입신청 및 납부 기록은 참석 여부와 별도로 유지합니다.</p><p>총회 참석 의사: '+(special.assemblyRequested===false?'미신청':'신청 접수')+'</p></div><button id="specialAttendanceIntent" type="button">'+(special.assemblyRequested===false?'총회 참석 의사 등록':'총회 참석 의사 취소')+'</button><p class="hint">정회원 승인 및 실제 참석 확정은 별도입니다. 가입신청 수정·취소는 담당 관리자에게 문의해 주세요.</p><a href="../../../member?apply=1">가입 신청 세부정보 확인</a>';

 const options=specialStores.map(x=>'<option value="'+E(x.id)+'" '+(special.storeId===x.id?'selected':'')+'>'+E(x.name)+'</option>').join('');
 return head+'<div class="notice"><strong>신규 가입 안내</strong><p>가입비 50,000원 · 2027년도 연회비 60,000원 · 합계 110,000원</p><p>관리자가 실제 납부 내역을 각각 확인한 뒤 정회원 가입을 처리합니다. 신청은 접수 상태로 유지됩니다. 위임 대리 참여에는 가입비가 적용되지 않습니다.</p></div>'+(special.status==='pending'?'<p class="status">확인 요청 접수 · '+E(specialType(special.kind))+' · 임원 확인 대기</p>':'')
 +'<form id="specialForm"><label>참여 유형<select name="kind" required><option value="proxy" '+(special.kind==='proxy'?'selected':'')+'>위임 대리 참여</option><option value="same_day_member" '+(special.kind==='same_day_member'?'selected':'')+'>신규 정회원 가입신청</option></select></label>'
 +'<label>대표할 상가<select name="storeId" required><option value="">상가 선택</option>'+options+'</select></label>'
 +'<div class="fields"><label>실제 참여자 성명<input name="name" maxlength="100" required value="'+E(special.name||'')+'"></label><label>실제 참여자 연락처<input name="phone" type="tel" maxlength="24" required value="'+E(special.phone||'')+'"></label></div>'
 +'<label class="check"><input type="checkbox" name="consent" required> 확인 요청 처리에 필요한 개인정보 이용에 동의합니다.</label><button class="primary">확인 요청 접수</button></form>'
 +(special.status==='pending'?'<button id="specialWithdraw" type="button">확인 요청 취소</button>':'');
}
async function refreshSpecial(action='read',input={}){
 if(specialBusy||!authenticated||!rosterEnabled())return;specialBusy=true;specialOpen=true;
 try{
  if(action!=='read'){
    const result=await P.rpc('cgma_assembly_2026_special_request',{p_action:action,p:{...input,publishedRevision:s.published?.revision,...(Number.isSafeInteger(special?.version)?{version:special.version}:{})}},{auth:true});
    if(!['pending','withdrawn','completed'].includes(result?.status))throw Error('not confirmed');
  }
  const [record,shops]=await Promise.all([P.rpc('cgma_assembly_2026_special_request',{p_action:'read',p:{}},{auth:true}),P.rpc('cgma_assembly_2026_special_request',{p_action:'stores',p:{}},{auth:true})]);
  if(!record||!Array.isArray(shops))throw Error('unavailable');
  special=record;specialStores=shops;
  if(action!=='read')$('message').textContent=action==='attendance_intent'?'총회 참석 의사를 변경했습니다. 가입신청과 납부 기록은 유지됩니다.':action==='withdraw'?'확인 요청을 취소했습니다.':'확인 요청을 접수했습니다. 참석 확정은 임원 확인 후 가능합니다.';
 }catch{special={status:'unavailable'};specialStores=[];$('message').textContent='확인 요청을 처리하지 못했습니다. 최신 상태를 확인해 주세요.';}
 finally{specialBusy=false;render();}
}
let reviewStores=[];
async function refreshSpecialQueue(){
 if(!reviewAllowed||!rosterEnabled()||specialQueueLoading)return;specialQueueLoading=true;specialQueueError=false;
 try{const result=await P.rpc('cgma_assembly_2026_special_queue',{},{auth:true});if(!Array.isArray(result))throw Error('invalid_response');specialQueue=result;if(result.some(q=>q.kind==='same_day_member'&&q.storeId===null)){const shops=await P.rpc('cgma_assembly_2026_special_request',{p_action:'stores',p:{}},{auth:true});if(!Array.isArray(shops))throw Error('invalid_response');reviewStores=shops;}}catch{specialQueue=null;specialQueueError=true;}
 finally{specialQueueLoading=false;render();}
}
function newMemberReceiptControls(q){
 if(q.kind!=='same_day_member')return '';
 if(q.storeId===null)return '<p class="notice">신규 점포 확인 대기 · 점포 등록을 마친 뒤 연결해 주세요.</p><form data-resolve-index="'+E(String(specialQueue.indexOf(q)))+'"><label>확인된 점포<select name="store" required><option value="">점포 선택</option>'+reviewStores.map(st=>'<option value="'+E(st.id)+'">'+E(st.name)+'</option>').join('')+'</select></label><label class="check"><input type="checkbox" name="verified" required> 신청자의 실제 영업 점포를 확인했습니다.</label><button type="submit">확인된 점포 연결</button></form>';
 if(q.joiningFeeConfirmed&&q.annualFeeConfirmed)return '<p>납부 확인 완료 · 별도 정회원 승인 대기</p>';
 return '<form data-receipt-index="'+E(String(specialQueue.indexOf(q)))+'"><label class="check"><input type="checkbox" name="joining" '+(q.joiningFeeConfirmed?'checked disabled':'')+'> 가입비 50,000원 확인</label><label class="check"><input type="checkbox" name="annual" '+(q.annualFeeConfirmed?'checked disabled':'')+'> 2027년도 연회비 60,000원 확인</label><p class="hint">실제 입금 내역을 대조한 항목만 체크하세요. 가입 승인은 별도입니다.</p><button type="submit">확인 내역 기록</button></form>';
}

function specialQueuePanel(){
 return '<h3>대리 참여·당일 가입 확인 요청</h3><p class="hint">아래 요청은 참석 확정이 아닙니다. 실제 위임 또는 정회원 가입 완료 여부를 별도로 검증해야 합니다.</p><button id="specialQueueRefresh">확인 요청 목록 조회</button>'
 +(specialQueue===null?'':specialQueue.length?specialQueue.map(q=>'<p class="notice">'+E(specialType(q.kind))+' · '+E(q.store)+' · '+E(q.name)+' · '+E(q.phoneMasked)+' · 확인 대기</p>'+newMemberReceiptControls(q)).join(''):'<p>확인 대기 요청이 없습니다.</p>');
}

function signup(){const p=s.published;
 if(!p)return '<h2>참여신청</h2>'+notPublished;
 if(!authenticated)return '<h2>참여신청</h2><p>'+DAY+' 15:00~16:00 · '+venueText(p)+'</p><p>참여 신청은 에코디 통합 로그인 후 할 수 있습니다.</p><p><a class="action" href="'+E(P.loginUrl({selectProvider:true}))+'">로그인 방법 선택</a></p>'+participantNotice;
 if(s.role==='unverified'&&!rosterEnabled()&&!rosterPaused())return '<h2>참여신청</h2><p>통합 신원 확인이 필요합니다. 「회원·가입」 메뉴에서 정회원 신청을 먼저 진행해 주세요.</p>';
 const record=officer()?s.ownAttendance:s.attendance;const a=record&&record.revision===p.revision?record:null;
 const status=a?(a.choice==='참석'?(a.approved?'참석 신청 완료':'참석 신청 접수 · 임원 확인 대기'):'불참으로 응답'):'아직 신청하지 않았습니다';
 return '<h2>참여신청</h2><p>'+DAY+' 15:00~16:00 · '+venueText(p)+'</p><p class="status">내 신청 상태: <strong>'+E(status)+'</strong>'+(a?.present?' · 출석 확인':'')+(a?.paid?' · 기념품 전달 완료':'')+'</p>'
  +participantNotice
  +(rosterPaused()?'<p class="notice">정회원 확인 서비스가 일시 중지되었습니다. 기존 신청 내역은 보존되며 신청 변경은 재개 후 가능합니다.</p>':rosterEnabled()?rosterSignup(a):((s.role==='guest'?'<p class="hint">상권 관계자 신청은 임원 확인 후 확정됩니다.</p>':'')
  +(a?.present?'':'<form id="rsvp" class="rsvp"><label class="choice"><input type="radio" name="choice" value="참석" required '+(a?.choice==='참석'?'checked':'')+'> 참석합니다</label><label class="choice"><input type="radio" name="choice" value="불참" '+(a?.choice==='불참'?'checked':'')+'> 참석하기 어렵습니다</label><button class="primary">'+(a?'신청 변경':'신청하기')+'</button></form>')))
  +(rosterEnabled()?specialPanel(a):'')
  +'<p class="hint">신청은 총회 전까지 변경할 수 있습니다. 실제 참석자에게 기념품(쓰레기봉투 50L 1묶음)을 드립니다.</p>';
}
function rosterReviewTab(){
 const heading='<h2>정회원 확인 관리</h2><p class="hint">명부 일치만으로 승인하지 않습니다. 등록 연락처 또는 대면으로 신청자 본인과 로그인 계정을 확인한 뒤 승인해 주세요.</p><button id="reviewRefresh" type="button">승인 대기 목록 새로고침</button>';
 if(!reviewQueue)return heading+'<p role="status">확인 요청 목록을 불러오고 있습니다.</p>';
 if(reviewQueue.status!=='review_queue')return heading+'<p role="status">승인 권한 또는 서비스 연결을 확인하지 못했습니다.</p>';
 if(!reviewQueue.items.length)return heading+'<p>확인 대기 중인 요청이 없습니다.</p>';
 return heading+reviewQueue.items.map((x,i)=>x.status!=='candidate'?'<p class="notice">요청 '+E(String(x.personId).slice(0,8))+' · 명부 또는 점포 연결 확인 필요</p>':
 '<details class="row"><summary><span>'+E(x.store)+' · '+E(x.name)+'</span><small>'+E(x.phoneMasked)+'</small></summary>'
 +'<form data-roster-review="'+i+'"><p>명부 번호 '+E(x.rosterNo)+' · 요청 '+E(String(x.personId).slice(0,8))+'</p>'
 +'<label>본인 확인 방식<select name="reviewMethod" required><option value="">선택</option><option value="registered_contact">등록 연락처로 직접 확인</option><option value="in_person">대면으로 직접 확인</option></select></label>'
 +'<label class="check"><input name="attest" type="checkbox" required> 신청자 본인과 해당 로그인 계정을 직접 확인했습니다.</label>'
 +'<button class="primary" type="submit">정회원 연결 승인</button></form></details>').join('');
}
async function refreshReview(input){
 if(!reviewAllowed||!rosterEnabled()||reviewBusy)return;
 reviewBusy=true;
 try{
  if(input){const result=await P.rosterReview(input);$('message').textContent=result.status==='confirmed'?'정회원 연결을 승인했습니다.':'승인되지 않았습니다. 요청과 권한을 다시 확인해 주세요.';}
  const latest=await P.rosterReview();
  if(latest.status==='forbidden'||latest.status==='identity_required'){reviewAllowed=false;reviewQueue=null;active=signupTab;}
  else reviewQueue=latest;
 }catch{reviewQueue={status:'unavailable'};}
 finally{reviewBusy=false;render();}
}
function attendance(){const rev=s.published?.revision;if(rev==null)return '<h2>참석관리</h2><p>공개 후 참여 신청이 시작됩니다.</p>';
 const current=Object.entries(s.attendance||{}).filter(([,a])=>a.revision===rev);const yes=current.filter(([,a])=>a.choice==='참석');
 const present=yes.filter(([,a])=>a.present).length,paid=yes.filter(([,a])=>a.paid).length;
 return '<h2>참석관리</h2><div class="counts"><span>참석 신청<b>'+yes.length+'</b></span><span>불참<b>'+(current.length-yes.length)+'</b></span><span>출석<b>'+present+'</b></span><span>기념품<b>'+paid+'</b></span></div>'
  +(yes.length?yes.map(([person,a])=>'<details class="row"><summary><span>'+(a.role==='guest'?'상권 관계자':a.role==='officer'?'임원':'정회원')+' · '+E(person.slice(0,8))+(a.note==='신규신청자'?' · 신규신청자':'')+'</span><small>'+(a.paid?'기념품 전달':a.present?'출석':a.approved?'신청 확정':'확인 대기')+'</small></summary><div class="actions">'
   +(!a.approved?'<button data-action="approve_guest" data-person="'+E(person)+'">관계자 참석 확인</button>':'')
   +(a.approved&&!a.present?'<button data-action="checkin" data-person="'+E(person)+'">출석 확인(당일)</button>':'')
   +(a.present&&!a.paid?'<button data-action="gift_record" data-gift="'+GIFT+'" data-person="'+E(person)+'">기념품 전달 기록</button>':'')
   +'</div></details>').join(''):'<p>아직 참석 신청이 없습니다.</p>')
  +(reviewAllowed&&rosterEnabled()?'<h3>신규 가입신청자 명단</h3><p class="hint">참석 확정 인원과 별도로 관리합니다. 비고: 신규신청자</p>'+(specialQueueError?'<p class="notice">신규 신청 목록 조회에 실패했습니다. 다시 확인해 주세요.</p>':specialQueue===null?'<p>신규 신청 목록 확인 중입니다.</p>':'')+'<button id="specialQueueRefresh">신규 신청 목록 조회</button>'+((specialQueue||[]).filter(q=>q.kind==='same_day_member'&&q.assemblyRequested!==false).map(q=>'<p class="notice">'+E(q.store)+' · '+E(q.name)+' · '+E(q.phoneMasked)+'<br>비고: 신규신청자 · 가입비 '+(q.joiningFeeConfirmed?'확인':'미확인')+' · 연회비 '+(q.annualFeeConfirmed?'확인':'미확인')+'</p>'+newMemberReceiptControls(q)).join('')):'')
  +'<p class="hint">전달 기록은 구매 기능이 아닙니다. 출석 확인은 총회 당일부터 가능합니다.</p>';
}
function publishTab(){const p=s.published;
 return '<h2>공개관리</h2><p>공개와 공개 취소는 <strong>회장(최고관리자) 승인</strong>으로 진행합니다. 다른 임원의 추가 승인은 필요하지 않습니다.</p>'
  +'<p class="status">현재 상태: <strong>'+(p?'공개 중 (공개본 '+E(p.revision)+')':'공개 전')+'</strong></p>'
  +(chair()?'<div class="actions"><button class="primary" id="publish">'+(p?'작업본으로 공개본 갱신':'회장 승인 · 회원에게 공개')+'</button>'+(p?'<button id="withdraw">공개 취소</button>':'')+'</div><p class="hint">일반 공지와 참여신청이 열립니다. 상세 회의안건은 확인된 정회원에게만 제공합니다. 경과보고와 총회예산안은 별도 승인합니다. 기존 참여 신청은 유지됩니다. 회원 알림은 자동 발송하지 않습니다.</p>'
   :'<p class="hint">회장 계정으로 로그인하면 공개 승인 버튼이 표시됩니다.</p>')
 +'<h3>당일 자료 공개</h3><p>12월 17일 오후 3시부터 정회원에게 별도 승인한 경과보고·총회예산안을 제공합니다.</p><p class="status">'+(s.materialsAvailable===true?'별도 자료 공개 완료':'별도 자료 공개 전')+'</p>'
 +(chair()&&p&&s.materialsReleaseVersion===2?'<button id="publishMaterials" '+(s.materialsDue===true?'':'disabled')+'>회장 승인 · 당일 자료 공개</button>':'');
}
function parseRows(text,cols){return String(text).split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{const v=l.split('|').map(x=>x.trim());while(v.length<cols)v.push('');return v;});}
function draftPayload(extra){const d=s.draft;return {date:'2026-12-17',start:'15:00',end:'16:00',venue:d.venue,venueConfirmed:Boolean(d.venueConfirmed),gift:GIFT,count:Number(d.count),progress:(d.progress||[]).map(x=>({period:x.period,title:x.title,detail:x.detail})),agenda:(d.agenda||[]).filter(a=>typeof a==='object'),budgetLines:(d.budgetLines||[]).map(l=>({item:l.item,basis:l.basis,qty:String(l.qty),unit:String(l.unit)})),...extra};}

// Persistent overview contains only general notice fields, never a draft or private material.
function renderOverview(){
 const el=$('overview');const d=s.published;
 if(!d){el.innerHTML='<p class="overview-unpublished">총회 공지는 회장 승인 후 공개됩니다.</p>';return;}
 el.innerHTML='<div class="overview-fact"><span>일시</span><strong>12월 17일(목) · 15:00~16:00</strong></div>'
 +'<div class="overview-fact"><span>장소</span><strong>'+venueText(d)+'</strong></div>'
 +'<div class="overview-fact overview-policy"><span>자료 안내</span><strong>상세 자료는 정회원 전용</strong><small>총회 종료 후에도 회원 확인이 필요합니다.</small></div>';
}
function renderNavigation(sections){
 const tabs=$('tabs'),names=Object.keys(sections),general=names.filter(n=>!['참석관리','공개관리','정회원 확인 관리'].includes(n)),management=names.filter(n=>!general.includes(n));
 tabs.replaceChildren();tabs.dataset.count=String(names.length);
 const group=(label,items)=>{
  const block=document.createElement('div');block.className='tab-group';
  const heading=document.createElement('p');heading.className='tab-group-label';heading.textContent=label;block.append(heading);
  const grid=document.createElement('div');grid.className='tab-grid';grid.dataset.count=String(items.length);
  for(const name of items){
   const b=document.createElement('button');b.type='button';b.textContent=name;b.dataset.section=name;
   b.setAttribute('aria-pressed',String(active===name));b.setAttribute('aria-controls','content');
   b.onclick=()=>{if(active===name)return;active=name;materials=null;if(name==='정회원 확인 관리')reviewQueue=null;
    const u=new URL(location.href);u.searchParams.set('tab',name);history.replaceState(history.state,'',u);$('message').textContent='';render();
    [...$('tabs').querySelectorAll('button')].find(x=>x.dataset.section===name)?.focus({preventScroll:true});
   };grid.append(b);
  }
  block.append(grid);tabs.append(block);
 };
 group('총회 안내',general);if(management.length)group('임원 관리',management);
}

function render(){
 $('account').replaceChildren();const status=document.createElement('small');
 status.textContent=chair()?'회장(최고관리자)':officer()?'임원':s.role==='member'?(rosterEnabled()?'회원 계정':'정회원'):s.role==='guest'?'상권 관계자':s.role==='unverified'?'통합 신원 확인 필요':'로그인 전';$('account').append(status);
 if(!authenticated){const a=document.createElement('a');a.className='action';a.href=P.loginUrl({selectProvider:true});a.textContent='에코디 통합 로그인';$('account').append(a);}
 else{const b=document.createElement('button');b.textContent='로그아웃';b.onclick=async()=>{try{await P.signOut();location.reload()}catch{$('message').textContent='로그아웃 실패'}};$('account').append(b);}
 const sections={'기본계획':basicPlan,'회의안건':agendaTab,'경과보고':progressTab,'총회예산안':budgetTab,'참여신청':signup,...(officer()?{'참석관리':attendance,'공개관리':publishTab}:{}),...(reviewAllowed&&rosterEnabled()?{'정회원 확인 관리':()=>rosterReviewTab()+specialQueuePanel()}:{})};
 if(!Object.hasOwn(sections,active)){const requested=signupRequested(new URL(location.href).searchParams.get('tab'));active=Object.hasOwn(sections,requested)?requested:'기본계획';}
 renderOverview();renderNavigation(sections);
 $('content').setAttribute('aria-label',active);$('content').innerHTML=sections[active]();
 const bind=(id,fn)=>{const f=$(id);if(f)f.onsubmit=e=>{e.preventDefault();fn(Object.fromEntries(new FormData(f)));}};
 bind('planForm',v=>save('draft',draftPayload({venue:v.venue,count:Number(v.count),venueConfirmed:v.venueConfirmed==='on'})));
 bind('progressForm',v=>save('draft',draftPayload({progress:parseRows(v.progress,3).map(([period,title,detail])=>({period,title,detail}))})));
 bind('agendaForm',v=>save('draft',draftPayload({agenda:parseRows(v.agenda,4).map(([time,kind,title,detail])=>({time,kind:['진행','보고','심의·의결'].includes(kind)?kind:'진행',title,detail}))})));
 bind('budgetForm',v=>save('draft',draftPayload({budgetLines:parseRows(v.lines,4).map(([item,basis,qty,unit])=>({item,basis,qty:qty.replace(/[^0-9]/g,'')||'0',unit:unit.replace(/[^0-9]/g,'')||'0'}))})));
 bind('rsvp',v=>{if(!rosterEnabled()&&!rosterPaused())save('rsvp',v,'참여 신청을 저장했습니다.')});
 bind('rosterClaim',v=>{if(v.consent==='on')refreshRoster({store:v.store,name:v.name,phone:v.phone})});
 bind('verifiedRsvp',v=>{if(rosterEnabled()&&roster?.status==='confirmed')save('rsvp_verified',v.choice==='불참'?{choice:v.choice}:{choice:v.choice,storeId:roster.profile.storeId,name:v.name,phone:v.phone,participationType:'self'},'참여 신청을 저장했습니다.')});
 if($('specialOpen'))$('specialOpen').onclick=()=>refreshSpecial();
 if($('specialWithdraw'))$('specialWithdraw').onclick=()=>{if(confirm('확인 요청을 취소하시겠습니까?'))refreshSpecial('withdraw')};
 if($('specialAttendanceIntent'))$('specialAttendanceIntent').onclick=()=>refreshSpecial('attendance_intent',{attend:special.assemblyRequested===false});
 bind('specialForm',v=>refreshSpecial('submit',{kind:v.kind,storeId:v.storeId,name:v.name,phone:String(v.phone||'').replace(/[^0-9]/g,''),consent:v.consent==='on'}));
 if($('specialQueueRefresh'))$('specialQueueRefresh').onclick=()=>refreshSpecialQueue();
 document.querySelectorAll('[data-receipt-index]').forEach(f=>f.onsubmit=async e=>{
  e.preventDefault();const q=specialQueue?.[Number(f.dataset.receiptIndex)];
  if(!reviewAllowed||!q||q.kind!=='same_day_member'||specialQueueLoading)return;
  const v=new FormData(f),joining=v.get('joining')==='on',annual=v.get('annual')==='on';
  if(!joining&&!annual)return;
  if(!confirm('실제 납부 기록과 대조한 항목을 확인 상태로 기록하시겠습니까?'))return;
  specialQueueLoading=true;f.querySelector('button').disabled=true;
  try{
   const result=await P.rpc('cgma_assembly_2026_confirm_new_member_fees',{p_person:q.personId,p_version:q.version,p_joining:joining,p_annual:annual},{auth:true});
   if(result?.status!=='pending')throw Error('invalid_response');
   $('message').textContent='확인 내역을 기록했습니다. 신규 신청 접수 상태는 유지됩니다.';
  }catch{$('message').textContent='확인 내역을 기록하지 못했습니다.';}
  finally{specialQueueLoading=false;await refreshSpecialQueue();}
 });

 document.querySelectorAll('[data-resolve-index]').forEach(f=>f.onsubmit=async e=>{
  e.preventDefault();const q=specialQueue?.[Number(f.dataset.resolveIndex)],v=new FormData(f);
  if(!reviewAllowed||!q||q.storeId!==null||v.get('verified')!=='on'||!reviewStores.some(x=>x.id===v.get('store'))||specialQueueLoading)return;
  specialQueueLoading=true;f.querySelector('button').disabled=true;
  try{const result=await P.rpc('cgma_new_member_resolve_store',{p_person:q.personId,p_version:q.version,p_store:v.get('store')},{auth:true});if(result?.status!=='pending')throw Error('invalid_response');$('message').textContent='점포 연결을 확인했습니다. 납부 확인 및 가입 승인은 별도입니다.';}
  catch{$('message').textContent='점포 확인 기록을 저장하지 못했습니다.';}
  finally{specialQueueLoading=false;await refreshSpecialQueue();}
 });
 if((active==='참석관리'||active==='정회원 확인 관리')&&reviewAllowed&&rosterEnabled()&&specialQueue===null&&!specialQueueLoading&&!specialQueueError)refreshSpecialQueue();
 if($('materialsRefresh'))$('materialsRefresh').onclick=()=>refreshMaterials(true);
 if($('publishMaterials'))$('publishMaterials').onclick=()=>{if(confirm('현재 승인된 경과보고와 총회예산안을 정회원에게 별도 공개하시겠습니까?'))publishMaterials()};
 if((active==='회의안건'||((active==='경과보고'||active==='총회예산안')&&s.materialsAvailable===true))&&!officer()&&authenticated&&s.published&&!materials&&!materialsBusy)refreshMaterials();
 if($('reviewRefresh'))$('reviewRefresh').onclick=()=>refreshReview();
 document.querySelectorAll('[data-roster-review]').forEach(f=>f.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f));const x=reviewQueue?.items?.[Number(f.dataset.rosterReview)];if(x?.status==='candidate'&&v.attest==='on'&&['in_person','registered_contact'].includes(v.reviewMethod)){f.querySelector('button').disabled=true;refreshReview({personId:x.personId,storeId:x.storeId,version:x.version,reviewMethod:v.reviewMethod});}});
 if(active==='정회원 확인 관리'&&reviewAllowed&&!reviewQueue&&!reviewBusy)refreshReview();
 if($('rosterRefresh'))$('rosterRefresh').onclick=()=>refreshRoster();
 if(active===signupTab&&rosterEnabled()&&authenticated&&!roster&&!rosterBusy)refreshRoster();
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{if(confirm('이 기록을 저장하시겠습니까?'))save(b.dataset.action,{person:b.dataset.person,gift:b.dataset.gift})});
 if($('publish'))$('publish').onclick=()=>{if(confirm('회장 승인으로 총회 계획을 회원에게 공개하시겠습니까?'))save('publish',{confirm:true},'공개했습니다.')};
 if($('withdraw'))$('withdraw').onclick=()=>{if(confirm('공개를 취소하시겠습니까? 회원 화면에서 계획이 숨겨집니다.'))save('withdraw',{confirm:true},'공개를 취소했습니다.')};
}
load();
})();
