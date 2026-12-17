(()=>{'use strict';
// 2026 제3회 정기총회 — 기본계획 · 회의안건 · 경과보고 · 예산안 · 참여신청 (+ 임원: 참석관리, 공개관리)
const P=window.CGMA_PROGRAMS, $=id=>document.getElementById(id), E=x=>P.esc(x);
const won=x=>Number(x||0).toLocaleString('ko-KR')+'원';
const DAY='2026년 12월 17일(목)';
const GIFT='쓰레기봉투 50L 1묶음';
let s=null,active='',busy=false,authenticated=false,roster=null,rosterBusy=false,reviewAllowed=false,reviewQueue=null,reviewBusy=false,materials=null,materialsBusy=false;
const rosterEnabled=()=>s?.rosterParticipationVersion===1;
const rosterPaused=()=>s?.rosterParticipationPaused===true;
const signupTab='참가신청';
const signupRequested=value=>value==='참여신청'?signupTab:value==='총회예산안'?'예산안':value==='기본개요'?'기본계획':value;
let myName='',rosterEditing=null,memberEditing=null;
// 예산안 탭 안의 세부 보기: 총회 행사 예산 · 2026년 결산 · 2027년 예산(결산·예산은 EKODI 상인회 회계에서 총무가 공개한 항목별 합계만).
const BUDGET_VIEWS=[['assembly','총회 예산'],['2026','2026년 결산'],['2027','2027년 예산'],['2027-settle','2027년 결산']];
const ACCOUNTING_ADMIN='https://ekodi.kr/cgma/admin/accounting?tab=settings';
let budgetView='',summaries={};
const ACC_BASE=(location.hostname==='ekodi.kr'?'':'https://ekodi.kr')+'/storage/api/control/storage/google/cheonggye-accounting';
const summaryUrl=y=>ACC_BASE+'/public-summary?year='+encodeURIComponent(y);
const ACCOUNTS_ADMIN='https://ekodi.kr/cgma/admin/accounting?tab=accounts';
// ── 총회 출석 QR 체크(2026-12-14 회장 요청) ──
// 임원이 참석관리에서 총회용 QR을 띄우거나 인쇄 → 참석자가 휴대폰으로 찍으면 ?checkin=코드 로 이 페이지가 열리고,
// 상호·성명·본인/대리를 골라 스스로 출석을 체크한다(서버 cgma_assembly_2026_checkin, 총회 당일만 기록).
const CHECKIN_CODE=(()=>{const c=new URL(location.href).searchParams.get('checkin')||'';return /^[a-z0-9]{12}$/.test(c)?c:'';})();
const CHECKIN_BASE='https://cgma.or.kr/programs/assembly/2026/?checkin=';
const QR_LIB=new URL('qrcode.min.js?v=1',document.currentScript?.src||location.href).href;
let checkinDone=null,checkinBusy=false,qrCode='',qrRotateArmed=false;
const checkinMsg=m=>m.includes('invalid_code')?'QR이 바뀌었거나 맞지 않습니다. 현장에 있는 QR을 다시 찍어 주세요.':m.includes('event_not_started')?'출석 체크는 총회 당일(12월 17일)에 할 수 있습니다.':m.includes('checkin_closed')?'총회 출석 체크가 끝났습니다. 상인회에 말씀해 주세요.':m.includes('checkin_busy')?'출석 체크가 몰리고 있습니다. 잠시 후 다시 눌러 주세요.':m.includes('store_and_name_required')?'상호와 성명을 입력해 주세요.':m.includes('checkin_unavailable')?'아직 총회 정보가 공개되지 않았습니다.':'출석을 체크하지 못했습니다. 잠시 후 다시 시도하거나 접수처에 말씀해 주세요.';
// 2026-12-15 회장 요청: 출석체크를 참가신청 옆 탭으로. QR로 들어오면 이 탭이 바로 열린다.
function checkinTab(){
 if(CHECKIN_CODE)return checkinCard();
 return '<section class="checkin-card" id="checkinCard"><h2>📱 총회 출석 체크</h2><p class="hint">'+DAY+' 정기총회 당일, 행사장에 있는 <b>출석 QR</b>을 휴대폰으로 찍으면 이 화면에서 상호·성명을 입력하고 본인 또는 대리로 출석을 체크할 수 있습니다.</p>'
  +'<p class="hint">기념품('+E(GIFT)+')은 실제 참석한 정회원에게 드립니다.</p>'+(officer()?'<p class="hint"><a href="?tab=참석관리">참석관리에서 출석 QR 띄우기·인쇄 →</a></p>':'')+'</section>';
}
function checkinCard(){
 if(!CHECKIN_CODE)return '';
 if(checkinDone){const d=checkinDone;
  return '<section class="checkin-card done" id="checkinCard"><h2>✅ 출석이 체크되었습니다</h2><p class="checkin-who"><b>'+E(d.store)+' · '+E(d.name)+'</b> 님'+(d.no?' · 연번 '+E(d.no):'')+' · '+(d.mode==='proxy'?'대리':'본인')+'</p>'
   +(d.status==='already'?'<p class="hint">이미 출석으로 체크되어 있었습니다.</p>':d.status==='walkin'?'<p class="hint">참가신청 명단에 없어 현장 참석자로 함께 등록했습니다.</p>':'')
   +'<p class="hint">참여등록이 완료되었습니다. 기념품('+E(GIFT)+')은 총회를 마친 뒤 나눠 드립니다. 함께 오신 분은 같은 QR로 각자 체크해 주세요.</p><button type="button" id="checkinAgain">다른 사람 출석 체크</button></section>';}
 const rec=s?(officer()?s.ownAttendance:s.attendance):null;const own=rec&&typeof rec==='object'&&rec.choice?rec:null;
 const store=own?.store||'',name=own?.name||myName||'';
 return '<section class="checkin-card" id="checkinCard"><h2>📱 총회 출석 체크</h2><p class="hint">'+DAY+' 정기총회 · 상호와 성명을 확인하고 출석 체크를 눌러 주세요.</p>'
  +'<form id="checkinForm" class="checkin-form"><label>상호<input name="store" maxlength="60" required autocomplete="organization" value="'+E(store)+'" placeholder="가게 이름"></label>'
  +'<label>성명<input name="name" maxlength="30" required autocomplete="name" value="'+E(name)+'" placeholder="참석자 이름"></label>'
  +'<fieldset class="checkin-mode"><legend>참석 방식</legend><label><input type="radio" name="mode" value="self" checked> 본인</label><label><input type="radio" name="mode" value="proxy"> 대리</label></fieldset>'
  +'<button type="submit" class="primary checkin-submit">출석 체크</button></form></section>';
}
function bindCheckin(){
 const f=$('checkinForm');
 if(f)f.onsubmit=async e=>{e.preventDefault();if(checkinBusy)return;const v=Object.fromEntries(new FormData(f));
  const store=String(v.store||'').trim(),name=String(v.name||'').trim();if(!store||!name){$('message').textContent='상호와 성명을 입력해 주세요.';return;}
  checkinBusy=true;f.querySelector('button').disabled=true;$('message').textContent='출석을 체크하고 있습니다…';
  try{const r=await P.rpc('cgma_assembly_2026_checkin',{p:{code:CHECKIN_CODE,store,name,mode:v.mode==='proxy'?'proxy':'self'}},{auth:authenticated});if(!r?.ok)throw Error('invalid_response');
   checkinDone=r;$('message').textContent='';render();$('checkinCard')?.scrollIntoView({block:'start'});}
  catch(err){$('message').textContent=checkinMsg(String(err?.message||''));}
  finally{checkinBusy=false;const b=f.querySelector('button');if(b)b.disabled=false;}};
 const again=$('checkinAgain');if(again)again.onclick=()=>{checkinDone=null;render();};
}
// 임원: 총회용 QR 표시·인쇄·새로 만들기(새로 만들면 이전 QR은 더 이상 쓸 수 없다)
function loadQrLib(){return window.QRCode?Promise.resolve():new Promise((ok,no)=>{const t=document.createElement('script');t.src=QR_LIB;t.onload=()=>ok();t.onerror=()=>no(Error('qr_lib'));document.head.append(t);});}
function qrPanel(){
 const qrCount=Object.values(s.attendance||{}).filter(a=>a&&a.present&&a.checkin==='qr').length;
 return '<div class="qr-panel np" id="qrPanel"><div class="qr-head"><b>📱 QR 출석</b><small>참석자가 찍으면 스스로 출석 체크(총회 당일) · QR 출석 <b>'+qrCount+'</b>명</small>'
  +'<button type="button" id="qrShow" class="primary">'+(qrCode?'QR 다시 그리기':'QR 띄우기')+'</button></div>'
  +(qrCode?'<div class="qr-box" id="qrBox"><div id="qrCanvas" aria-label="총회 출석 QR"></div><div class="qr-info"><p class="qr-title">2026 정기총회 출석 체크</p><p>휴대폰 카메라로 찍고<br>상호·성명을 확인한 뒤 「출석 체크」</p><p class="qr-url">'+E(CHECKIN_BASE+qrCode)+'</p>'
   +'<div class="qr-actions"><button type="button" id="qrPrint">🖨 QR 인쇄</button><button type="button" id="qrCopy">주소 복사</button><button type="button" id="qrRotate" class="danger">새 QR 만들기</button></div></div></div>':'')
  +'</div>';
}
async function drawQr(){const host=$('qrCanvas');if(!host||!qrCode)return;try{await loadQrLib();window.QRCode.toCanvas(CHECKIN_BASE+qrCode,{width:280,margin:2,errorCorrectionLevel:'M'},(err,canvas)=>{if(err){host.textContent='QR을 그리지 못했습니다.';return;}host.replaceChildren(canvas);});}catch{host.textContent='QR 도구를 불러오지 못했습니다. 아래 주소를 사용해 주세요.';}}
async function fetchQr(rotate){try{const r=await P.rpc('cgma_assembly_2026_checkin_code',{p_rotate:Boolean(rotate)},{auth:true});if(!r?.code)throw Error('invalid_response');qrCode=r.code;$('message').textContent=rotate?'새 QR을 만들었습니다. 이전에 인쇄한 QR은 더 이상 쓸 수 없습니다.':'';render();}catch{$('message').textContent='QR을 만들지 못했습니다. 임원 로그인 상태를 확인해 주세요.';}}
function bindQr(){
 const show=$('qrShow');if(show)show.onclick=()=>fetchQr(false);
 if(qrCode)drawQr();
 const pr=$('qrPrint');if(pr)pr.onclick=()=>{document.body.classList.add('qr-printing');const done=()=>{document.body.classList.remove('qr-printing');removeEventListener('afterprint',done);};addEventListener('afterprint',done);window.print();setTimeout(done,60000);};
 const cp=$('qrCopy');if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText(CHECKIN_BASE+qrCode);$('message').textContent='출석 체크 주소를 복사했습니다. 단체 카톡방 등에 보낼 수 있습니다.';}catch{$('message').textContent=CHECKIN_BASE+qrCode;}};
 const rot=$('qrRotate');if(rot)rot.onclick=()=>{if(!qrRotateArmed){qrRotateArmed=true;rot.textContent='한 번 더 누르면 새 QR(이전 QR 무효)';setTimeout(()=>{qrRotateArmed=false;if(rot.isConnected)rot.textContent='새 QR 만들기';},5000);return;}qrRotateArmed=false;fetchQr(true);};
}
async function loadSummary(y){
 if(summaries[y])return;summaries[y]={loading:true};
 try{const r=await fetch(summaryUrl(y),{cache:'no-store',credentials:'omit'});const j=await r.json();summaries[y]=r.ok&&j&&j.ok?j:{error:true};}
 catch{summaries[y]={error:true};}
 if(active==='예산안'&&budgetView.slice(0,4)===y)render();
}
const officer=()=>s?.role==='officer';
const chair=()=>officer()&&s.chair===true;
// 정회원·임원은 모든 탭, 그 밖의 방문자(비로그인·관계자)는 총회 개요·회의안건·참가신청만.
const memberView=()=>officer()||s?.role==='member';
// 2026-12-15 회장 요청: 로그인해 참가신청한 분(정회원이 아니어도)은 경과보고·예산안까지 본다(서버 reportsVisible). 참석자 명단은 정회원·임원만.
const reportsView=()=>memberView()||Boolean(s?.reportsVisible);
let publicDone=null;
// 화면 그대로 수정: 임원이 「화면에서 수정」을 누르면 보이는 목록·표가 그 자리에서 편집 칸이 된다(글상자 형식 없음).
let editMode='';
const EDITABLE=new Set(['기본계획','회의안건','경과보고','예산안']);
const ce=(f,v,cls,ph)=>'<span class="ce '+(cls||'')+'" contenteditable="true" role="textbox" data-f="'+f+'" data-ph="'+E(ph||'')+'">'+E(v??'')+'</span>';
const editBar=()=>officer()?(editMode===active?'<div class="savebar" role="region" aria-label="수정 저장"><span>화면에서 수정 중 · 작업본(공개본은 회장 승인 후 반영)</span><button type="button" id="editCancel">취소</button><button type="button" class="primary" id="editSave">작업본 저장</button></div>':'<p class="edit-toggle"><button type="button" id="editStart">✎ 화면에서 수정</button></p>'):'';
const rowTools=()=>'<span class="row-tools"><button type="button" data-move="-1" aria-label="위로">↑</button><button type="button" data-move="1" aria-label="아래로">↓</button><button type="button" class="danger" data-remove aria-label="삭제">삭제</button></span>';
const editing=()=>officer()&&editMode===active;
// Officers work on the draft; everyone else only ever sees the chair-approved publication.
const plan=()=>officer()?s.draft:s.published;
const materialGate=()=>s?.materialsReleaseVersion===2||rosterEnabled()||rosterPaused();
const agendaPlan=()=>officer()?s.draft:!materialGate()?s.published:(['agenda_only','released'].includes(materials?.status)&&materials.publishedRevision===s.published?.revision?{agenda:materials.agenda}:null);
const materialsPlan=()=>officer()?s.draft:!materialGate()?(reportsView()?s.published:null):(s.materialsAvailable===true&&materials?.status==='released'&&materials.publishedRevision===s.published?.revision?materials.materials:null);

// 참석관리 화면을 보고 있으면 30초마다 조용히 다시 불러와 QR 출석을 반영한다(입력·수정 중이거나 작업 중이면 건너뜀).
let refreshTimer=null;
function scheduleRefresh(){clearTimeout(refreshTimer);if(!officer()||active!=='참석관리'||document.hidden)return;
 refreshTimer=setTimeout(async()=>{const el=document.activeElement;
  if(busy||memberEditing||(el&&el.closest&&el.closest('#content')&&/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)&&el.type!=='checkbox')){scheduleRefresh();return;}
  try{const next=await P.rpc('cgma_assembly_2026_read',{},{auth:true});if(next?.role==='officer'&&next.revision!==s.revision){const y=scrollY;s=next;render();scrollTo(0,y);}}catch{}
  scheduleRefresh();},30000);}
document.addEventListener('visibilitychange',scheduleRefresh);
async function load(){
 $('content').textContent='';$('tabs').replaceChildren();
 try{
  await P.whenAuthReady();{const u=await P.currentUser();authenticated=Boolean(u);const m=u?.user_metadata||{};myName=m.name||m.full_name||m.display_name||(u?.email?u.email.split('@')[0]:'');}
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
// 상태 변경: 서버는 한 사람씩 저장하므로 선택한 사람을 차례로 저장한다(이미 그 상태인 사람은 건너뜀).
const attMsg=m=>m.includes('event_not_started')?'출석·기념품은 총회 당일(12월 17일)부터 체크할 수 있습니다.':m.includes('stale_revision')?'다른 임원이 먼저 바꿨습니다. 새로고침 후 다시 시도해 주세요.':m.includes('already_registered')?'이미 참석 신청되어 있습니다.':'저장하지 못했습니다. 임원으로 로그인했는지 확인해 주세요.';
async function setStatus(persons,status){
 if(busy)return;const rev=s.published?.revision;
 const targets=persons.filter(p=>{const a=s.attendance?.[p];return a&&a.revision===rev&&a.choice==='참석'&&attState(a)!==status;});
 const skipped=persons.length-targets.length;
 if(!targets.length){$('message').textContent='이미 모두 「'+attLabel(status)+'」 상태입니다.';return;}
 busy=true;document.querySelectorAll('#content button,#content input,#content select').forEach(b=>b.disabled=true);
 let done=0,fail=0,lastErr='';
 for(const person of targets){
  if(targets.length>1)$('message').textContent='변경 중… '+(done+fail+1)+' / '+targets.length;
  try{const next=await P.rpc('cgma_assembly_2026_attendance_set',{p:{person,status,revision:s.revision}},{auth:true});
   if(!next?.role)throw Error('invalid_response');s=next;done++;}catch(e){fail++;lastErr=String(e?.message||'');}
 }
 busy=false;render();
 $('message').textContent=(done?done+'명을 「'+attLabel(status)+'」(으)로 변경했습니다.':'')+(skipped&&targets.length>0&&persons.length>1?' 이미 같은 상태인 '+skipped+'명은 건너뛰었습니다.':'')+(fail?' '+fail+'명 실패: '+attMsg(lastErr):'');
}
const notPublished='<p class="notice">총회 계획을 회장 승인 후 공개합니다. 공개되면 이곳에서 확인할 수 있습니다.</p>';
const draftBadge=()=>officer()?'<p class="badge">'+(s.published?'임원 화면 · 공개본 '+E(s.published.revision)+' 기준 작업본':'임원 화면 · 아직 공개 전 작업본')+'</p>':'';
const venueText=d=>E(d.venue)+(d.venueConfirmed?'':' (예정)');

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
function basicPlan(){const d=plan();if(!d)return '<h2>기본계획</h2>'+notPublished;
 if(editing()){const x=s.draft;return '<h2>기본계획</h2>'+draftBadge()+'<dl class="plan editing">'
   +'<div><dt>일시</dt><dd>'+DAY+' 15:00~16:00 <small class="muted">(확정 · 수정 불가)</small></dd></div>'
   +'<div><dt>장소</dt><dd>'+ce('venue',x.venue,'wide','장소')+' <label class="inline-check"><input type="checkbox" data-f="venueConfirmed"'+(x.venueConfirmed?' checked':'')+'> 확정</label></dd></div>'
   +'<div><dt>예상 인원</dt><dd><input class="inline-num" type="number" min="1" max="500" data-f="count" value="'+E(x.count)+'">명</dd></div>'
   +'<div><dt>참석 기념품</dt><dd>실제 참석한 정회원 1인 '+E(x.gift)+' <small class="muted">(확정)</small></dd></div></dl>'+editBar();}
 const rows=[['행사명',E(d.title)],['주제',E(d.theme||'함께 성장하는 상권, 함께 만들어가는 청계')],['일시',DAY+' 오후 3시~4시 (15:00~16:00, 60분)'],['장소',venueText(d)],['참석 대상',E(d.audience)],['예상 인원',E(d.count)+'명'],['참석 기념품','실제 참석한 정회원 1인 '+E(d.gift)],['식사',E(d.meal||'식사 제공 없음')],...(d.budgetTotal!=null?[['예산',won(d.budgetTotal)+' (예산안 탭 참고)']]:[]),['참가 신청','누구나 「참가신청」 탭에서 상호·이름으로 신청'],...(s.attendingCount!=null?[['현재 신청','참석 신청 '+Number(s.attendingCount)+'명']]:[])];
 return '<h2>기본계획</h2>'+draftBadge()+'<dl class="plan">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+editBar();
}
// 2026-12-09 회장 요청: 탭 이름 「회의안건/순서」, 제목 아래 「진행 : 정경탁 기획팀장」, 안건은 시간·제목·구분·세부내용·담당을 한 줄(표 한 행)로.
const AGENDA_TITLE='회의안건/순서',HOST_DEFAULT='정경탁 기획팀장',AGENDA_KINDS=['진행','보고','심의·의결'];
const kindClass=k=>k==='심의·의결'?'vote':k==='보고'?'report':'run';
const agendaHead=edit=>'<thead><tr><th class="c-no" scope="col">순</th><th class="c-time" scope="col">시간</th><th scope="col">제목</th><th class="c-kind" scope="col">구분</th><th scope="col">세부내용</th><th class="c-owner" scope="col">담당</th>'+(edit?'<th class="c-tools" scope="col">순서·삭제</th>':'')+'</tr></thead>';
const agendaEditRow=a=>'<tr data-row><td class="c-no"></td><td class="c-time">'+ce('time',a.time,'time','시간')+'</td><td>'+ce('title',a.title,'title','안건명')+'</td><td class="c-kind"><select data-f="kind" aria-label="구분">'+AGENDA_KINDS.map(k=>'<option'+(k===a.kind?' selected':'')+'>'+k+'</option>').join('')+'</select></td><td>'+ce('detail',a.detail,'detail','세부내용(선택)')+'</td><td class="c-owner">'+ce('owner',a.owner,'owner','담당')+'</td><td class="c-tools">'+rowTools()+'</td></tr>';
function agendaTab(){const d=agendaPlan();if(!d)return '<h2>'+AGENDA_TITLE+'</h2>'+materialsNotice(true);
 const host=d.host??HOST_DEFAULT;
 if(editing())return '<h2>'+AGENDA_TITLE+'</h2>'+draftBadge()+'<p class="agenda-host">진행 : '+ce('host',host,'host','진행자')+'</p><div class="table-wrap"><table class="agenda-table editing">'+agendaHead(true)+'<tbody data-list="agenda">'
   +(s.draft.agenda||[]).filter(a=>typeof a==='object').map(agendaEditRow).join('')+'</tbody></table></div><p><button type="button" data-add="agenda">+ 안건 추가</button></p>'+editBar();
 let html='<h2>'+AGENDA_TITLE+'</h2>'+draftBadge()+(host?'<p class="agenda-host">진행 : <b>'+E(host)+'</b></p>':'')+'<p class="hint">'+DAY+' 15:00~16:00 · 의결은 총회 당일 현장에서 진행합니다.</p><div class="table-wrap"><table class="agenda-table">'+agendaHead(false)+'<tbody>'
  +(d.agenda||[]).map((a,i)=>typeof a==='string'?'<tr><td class="c-no">'+(i+1)+'</td><td></td><td class="c-title"><strong>'+E(a)+'</strong></td><td></td><td></td><td></td></tr>'
   :'<tr><td class="c-no">'+(i+1)+'</td><td class="c-time">'+E(a.time).replace('~','~<wbr>')+'</td><td class="c-title"><strong>'+E(a.title)+'</strong>'+((a.detail||a.owner)?'<small class="m-sub">'+E(a.detail||'')+(a.detail&&a.owner?' · ':'')+(a.owner?'담당 '+E(a.owner):'')+'</small>':'')+'</td><td class="c-kind"><span class="kind kind-'+kindClass(a.kind)+'">'+E(a.kind)+'</span></td><td class="c-detail">'+E(a.detail||'')+'</td><td class="c-owner">'+(a.owner?E(a.owner):'<span class="muted">—</span>')+'</td></tr>').join('')+'</tbody></table></div>';
 return html+editBar();
}
// 경과보고는 최근 활동이 위로 오도록 시기(YYYY.MM.DD) 내림차순으로 보여 준다. 편집 화면은 입력 순서 그대로.
const periodKey=t=>{const m=String(t||'').match(/(\d{4})\D?(\d{1,2})?\D?(\d{1,2})?/);return m?m[1]+String(m[2]||'0').padStart(2,'0')+String(m[3]||'0').padStart(2,'0'):'';};
const progressDesc=items=>items.map((x,i)=>[x,i]).sort((a,b)=>periodKey(b[0].period).localeCompare(periodKey(a[0].period))||b[1]-a[1]).map(([x])=>x);
function progressTab(){const d=materialsPlan();if(!d)return '<h2>경과보고</h2>'+materialsNotice();
 const items=d.progress||[];
 if(editing())return '<h2>지난 1년간 경과보고</h2>'+draftBadge()+'<ol class="progress editing" data-list="progress">'
   +(s.draft.progress||[]).map(x=>'<li data-row>'+ce('period',x.period,'period','시기')+'<div>'+ce('title',x.title,'title','활동명')+ce('detail',x.detail,'detail','내용(선택)')+'</div>'+rowTools()+'</li>').join('')
   +'</ol><p><button type="button" data-add="progress">+ 활동 추가</button></p>'+editBar();
 let html='<h2>지난 1년간 경과보고</h2>'+draftBadge()+'<p class="hint">2025년 12월 ~ 2026년 11월 · 회의안건 3번 순서에서 보고합니다.</p>'
  +(items.length?'<ol class="progress">'+progressDesc(items).map(x=>{const todo=/확인필요/.test(x.detail||'');return '<li'+(todo?' class="todo"':'')+'><span class="period">'+E(x.period)+'</span><div><strong>'+E(x.title)+'</strong>'+(x.detail?'<p>'+E(x.detail)+'</p>':'')+'</div></li>';}).join('')+'</ol>':'<p>등록된 경과가 없습니다.</p>');
 return html+editBar();
}
function budgetEditRow(l){return '<tr data-row><th scope="row">'+ce('item',l.item,'','항목')+'</th><td>'+ce('basis',l.basis,'','산출 근거')+'</td><td class="num"><input class="inline-num" type="number" min="0" max="99999" data-f="qty" value="'+E(l.qty)+'" aria-label="수량"></td><td class="num"><input class="inline-num wide" type="number" min="0" max="99999999" data-f="unit" value="'+E(l.unit)+'" aria-label="단가"></td><td class="num" data-amount>'+won(Number(l.qty)*Number(l.unit))+'</td><td>'+rowTools()+'</td></tr>';}
function budgetNav(){return '<nav class="subtabs" aria-label="예산안 보기">'+BUDGET_VIEWS.map(([k,l])=>'<button type="button" data-budget-view="'+k+'" aria-pressed="'+(budgetView===k)+'">'+l+'</button>').join('')+'</nav>';}
function yearTab(y){
 const view=y;y=view.slice(0,4);
 const label=(BUDGET_VIEWS.find(([k])=>k===view)||[,''])[1], settled=view==='2026'||view.endsWith('-settle'), future=settled&&Number(y)>new Date().getFullYear();
 const head='<h2>예산안</h2>'+budgetNav()+'<h3 class="subhead">'+label+'</h3>';
 const r=summaries[y];
 if(!r||r.loading){loadSummary(y);return head+'<p class="notice">상인회 회계 자료를 불러오는 중입니다.</p>';}
 if(r.error)return head+'<p class="notice">상인회 회계 자료를 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.</p>';
 if(!r.published&&future)return head+'<p class="notice">'+E(label)+'은 '+E(y)+'년 장부가 정리되면 이곳에 표시됩니다. 지금은 빈 양식입니다.</p>'+bankSection([],y,true);
 if(!r.published)return head+'<p class="notice">'+E(label)+'은 총무가 정리해 공개하면 이곳에 표시됩니다.</p>'+(officer()?'<p class="hint">임원 안내: <a href="'+E(ACCOUNTING_ADMIN)+'">상인회 수입·지출 관리 → 설정 → 총회 자료 공개</a>에서 '+y+'년을 체크하세요.'+(settled?'':' 2027년 장부가 없으면 먼저 ‘새 연도 시작’으로 만들어 주세요.')+'</p>':'');
 const asOf=r.checkedAt?new Date(r.checkedAt).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric'}):'';
 const table=(title,sec,inc)=>'<h4>'+title+'</h4><div class="table-wrap"><table class="settle"><thead><tr><th scope="col">항목</th>'+(settled?'<th scope="col">예산액</th><th scope="col">'+(inc?'수입액':'지출액')+'</th><th scope="col">차액</th>':'<th scope="col">산출 근거</th><th scope="col">예산액</th>')+'</tr></thead><tbody>'
  +sec.items.map(i=>'<tr><th scope="row">'+E(i.name)+'</th>'+(settled?'<td class="num">'+won(i.budget)+'</td><td class="num">'+won(i.actual)+'</td><td class="num">'+won(i.budget-i.actual)+'</td>':'<td>'+E(i.basis)+'</td><td class="num">'+won(i.budget)+'</td>')+'</tr>').join('')
  +'</tbody><tfoot><tr><th scope="row"'+(settled?'':' colspan="2"')+'>합계</th>'+(settled?'<td class="num">'+won(sec.budget)+'</td><td class="num"><strong>'+won(sec.actual)+'</strong></td><td class="num">'+won(sec.budget-sec.actual)+'</td>':'<td class="num"><strong>'+won(sec.budget)+'</strong></td>')+'</tr></tfoot></table></div>';
 return head+(settled?'<p class="hint">'+E(asOf)+' 기준 · 거래 '+Number(r.transactionCount||0).toLocaleString('ko-KR')+'건 반영 · 연말까지 집행분이 더해질 수 있습니다.</p>':'')
  +table('수입',r.income,true)+table('지출',r.expense,false)
  +(settled?'<p class="sum-line">잔액(차기 이월 예정) <strong>'+won(r.balance)+'</strong></p>'+bankSection(r.bankAccounts||[],y,future):'<p class="sum-line">수입 '+won(r.income.budget)+' · 지출 '+won(r.expense.budget)+(r.income.budget===r.expense.budget?' · 수지 균형':' · 차이 '+won(r.income.budget-r.expense.budget))+'</p>')
  +'<p class="hint">항목별 합계와 통장 잔액만 공개합니다. 거래 세부내역은 정회원 화면(<a href="https://ekodi.kr/cgma/member/accounting">수입·지출</a>)에서 볼 수 있습니다.</p>';
}
// 결산 화면의 통장현황: 용도·은행·잔액(계좌번호 제외)과 총무가 '총회 공개'로 지정한 통장사본.
function bankSection(list,y,blank){
 const rows=blank||!list.length?(list.length?list:[{purpose:'수입금 계좌'},{purpose:'적립금 계좌'},{purpose:'사업비 계좌'}]).map(a=>'<tr><th scope="row">'+E(a.purpose)+'</th><td>'+E(a.bank||'')+'</td><td class="num">—</td><td></td></tr>').join('')
  :list.map(a=>'<tr><th scope="row">'+E(a.purpose)+'</th><td>'+E(a.bank)+'</td><td class="num">'+(a.balance==null?'확인필요':won(a.balance))+'</td><td>'+E(a.note||'')+'</td></tr>').join('');
 const total=blank?0:list.reduce((n,a)=>n+(Number(a.balance)||0),0);
 const photos=blank?[]:list.filter(a=>a.proof);
 return '<h4>통장현황</h4><div class="table-wrap"><table class="settle bank"><thead><tr><th scope="col">용도</th><th scope="col">은행</th><th scope="col">잔액</th><th scope="col">비고</th></tr></thead><tbody>'+rows+'</tbody>'
  +(blank?'':'<tfoot><tr><th scope="row" colspan="2">통장 잔액 합계</th><td class="num"><strong>'+won(total)+'</strong></td><td></td></tr></tfoot>')+'</table></div>'
  +(photos.length?'<div class="bank-proofs">'+photos.map(a=>'<figure><a href="'+E(ACC_BASE+'/public-proofs/'+a.proof.id)+'" target="_blank" rel="noopener"><img loading="lazy" alt="'+E(a.purpose)+' 통장사본" src="'+E(ACC_BASE+'/public-proofs/'+a.proof.id)+'"></a><figcaption>'+E(a.purpose)+' · '+E(String(a.proof.uploadedAt||'').slice(0,10))+'</figcaption></figure>').join('')+'</div>'
   :'<p class="hint">'+(blank?E(y)+'년 말 잔액과 통장사본을 이곳에 붙입니다.':'공개된 통장사본이 아직 없습니다.')+'</p>')
  +(officer()?'<p class="hint">임원 안내: <a href="'+E(ACCOUNTS_ADMIN)+'">수입·지출 관리 → 통장현황</a>에서 ‘📷 통장사본 찍기’로 올리고 ‘총회 공개’를 체크하면 이곳에 보입니다. 계좌번호가 보이면 가린 사진을 올려 주세요.</p>':'');
}
function budgetTab(){const d=materialsPlan();
  if(!d)return '<h2>예산안</h2>'+materialsNotice();
 if(!budgetView){const v=new URL(location.href).searchParams.get('view');budgetView=BUDGET_VIEWS.some(([k])=>k===v)?v:'assembly';}
 if(budgetView!=='assembly')return yearTab(budgetView);
 if(!d)return '<h2>예산안</h2>'+budgetNav()+notPublished;
 if(editing())return '<h2>예산안</h2>'+budgetNav()+'<h3 class="subhead">총회 예산</h3>'+draftBadge()+'<div class="table-wrap"><table class="budget editing" data-list="budget"><thead><tr><th scope="col">항목</th><th scope="col">산출 근거</th><th scope="col">수량</th><th scope="col">단가(원)</th><th scope="col">금액</th><th scope="col"><span class="sr">관리</span></th></tr></thead><tbody>'
   +(s.draft.budgetLines||[]).map(budgetEditRow).join('')+'</tbody><tfoot><tr><th scope="row" colspan="4">합계</th><td class="num"><strong data-total>'+won(s.draft.budgetTotal)+'</strong></td><td></td></tr></tfoot></table></div>'
   +'<p><button type="button" data-add="budget">+ 항목 추가</button></p><p class="hint">금액과 합계는 수량×단가로 자동 계산됩니다.</p>'+editBar();
 const lines=d.budgetLines||[];
 let html='<h2>예산안</h2>'+budgetNav()+'<h3 class="subhead">총회 예산</h3>'+draftBadge()+'<div class="table-wrap"><table class="budget"><thead><tr><th scope="col">항목</th><th scope="col">산출 근거</th><th scope="col">수량</th><th scope="col">단가</th><th scope="col">금액</th></tr></thead><tbody>'
  +lines.map(l=>'<tr><th scope="row">'+E(l.item)+'</th><td>'+E(l.basis)+'</td><td class="num">'+Number(l.qty).toLocaleString('ko-KR')+'</td><td class="num">'+won(l.unit)+'</td><td class="num">'+won(l.amount)+'</td><td class="calc">'+Number(l.qty).toLocaleString('ko-KR')+' × '+won(l.unit)+'</td></tr>').join('')
  +'</tbody><tfoot><tr><th scope="row" colspan="4">합계</th><td class="num"><strong>'+won(d.budgetTotal)+'</strong></td></tr></tfoot></table></div>'
  +'<ul class="budget-notes"><li>기념품(쓰레기봉투 50L 1묶음)은 실제 참석한 정회원에게만 전달하며, 미참석 인원분은 구매하지 않습니다.</li><li>1묶음 매수와 단가는 구매 시 확인합니다(확인필요).</li><li>식사는 제공하지 않습니다.</li><li>집행 내역은 상인회 회계 기준에 따라 정리합니다.</li></ul>';
 return html+editBar();
}
function publicSignup(p){
 const done=publicDone?'<p class="status">신청이 접수되었습니다: <strong>'+E(publicDone.no)+'번 · '+E(publicDone.store)+' · '+E(publicDone.name)+'</strong><br>임원 확인 후 확정됩니다. 변경·취소는 상인회 임원에게 문의해 주세요.</p>':'';
 return '<h2>참가신청</h2><p>'+DAY+' 15:00~16:00 · '+venueText(p)+'</p>'+done
  +'<form id="publicRsvp" class="rsvp"><label>상호<input name="store" maxlength="60" required autocomplete="organization" placeholder="예: 청계분식"></label><label>이름<input name="name" maxlength="30" required autocomplete="name" placeholder="예: 홍길동"></label><button class="primary">참석 신청</button></form>'
  +'<p class="hint">로그인 없이 누구나 신청할 수 있습니다. 상호·이름은 참석자 명단(신청순)에 표시됩니다. 실제 참석한 정회원에게 기념품(쓰레기봉투 50L 1묶음)을 드립니다.</p>'
  +(authenticated?'':'<p class="hint">상인회 정회원은 <a href="'+E(P.loginUrl())+'">로그인</a>하면 예산안·경과보고·참석자 명단까지 볼 수 있고, 신청 변경도 직접 할 수 있습니다.</p>');
}

// 임원: 참석자 명단의 상호·이름을 줄에서 바로 고친다(엔터 저장·Esc 취소).
async function saveRoster(row){const person=row.dataset.rosterPerson,store=row.querySelector('[name=store]').value.trim(),name=row.querySelector('[name=name]').value.trim();
 if(!name){$('message').textContent='이름을 입력해 주세요.';return}
 if(busy)return;busy=true;row.querySelectorAll('input,button').forEach(b=>b.disabled=true);
 try{const next=await P.rpc('cgma_assembly_2026_attendance_set',{p:{person,store,name,revision:s.revision}},{auth:true});if(!next?.role)throw Error('invalid_response');s=next;rosterEditing=null;busy=false;render();$('message').textContent='참석자 명단을 수정했습니다.';}
 catch(e){busy=false;render();$('message').textContent=String(e?.message||'').includes('stale_revision')?'다른 임원이 먼저 바꿨습니다. 새로고침 후 다시 시도해 주세요.':'저장하지 못했습니다. 임원으로 로그인했는지 확인해 주세요.';}}
function attendanceRoster(){
 const list=s.roster||[];
 return '<h2>참석자 명단</h2><p class="hint">참석 신청 순서대로 표시합니다 · 총 '+list.length+'명</p>'
  +(list.length?'<div class="table-wrap"><table class="settle roster"><thead><tr><th scope="col">연번</th><th scope="col">상호</th><th scope="col">이름</th>'+(officer()?'<th scope="col">상태</th>':'')+'</tr></thead><tbody>'
  +list.map(x=>officer()&&rosterEditing===x.person
    ?'<tr class="roster-edit" data-roster-person="'+E(x.person)+'"><td class="num">'+E(x.no)+'</td><td><input name="store" maxlength="60" value="'+E(x.store||'')+'" placeholder="상호" aria-label="상호"></td><td><input name="name" maxlength="40" value="'+E(x.name||'')+'" placeholder="이름" aria-label="이름"></td><td><button type="button" class="primary" data-roster-save>저장</button> <button type="button" data-roster-cancel>취소</button></td></tr>'
    :'<tr><td class="num">'+E(x.no)+'</td><td>'+(x.store?E(x.store):'<span class="muted">미입력</span>')+'</td><td>'+E(x.name)+'</td>'+(officer()?'<td>'+(x.paid?'기념품 전달':x.present?'출석':x.approved?'확정':'확인 대기')+(x.role==='public'?' · 비로그인 신청':'')+' <button type="button" class="roster-edit-btn" data-roster-edit="'+E(x.person)+'">수정</button></td>':'')+'</tr>').join('')
  +'</tbody></table></div>':'<p class="notice">아직 참석 신청이 없습니다.</p>');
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

function specialAttendanceQueue(){
 const rows=(specialQueue||[]).filter(q=>q.kind==='same_day_member'&&q.assemblyRequested!==false);
 return '<h3>신규 가입신청자 명단</h3><p class="hint">참석 확정 인원과 별도로 관리합니다. 비고: 신규신청자</p>'+(specialQueueError?'<p class="notice">신규 신청 목록 조회에 실패했습니다.</p>':specialQueue===null?'<p>신규 신청 목록 확인 중입니다.</p>':'')+'<button id="specialQueueRefresh">신규 신청 목록 조회</button>'+rows.map(q=>'<p class="notice">'+E(q.store)+' · '+E(q.name)+' · '+E(q.phoneMasked)+'<br>비고: 신규신청자 · 가입비 '+(q.joiningFeeConfirmed?'확인':'미확인')+' · 연회비 '+(q.annualFeeConfirmed?'확인':'미확인')+'</p>'+newMemberReceiptControls(q)).join('');
}
function specialQueuePanel(){
 return '<h3>대리 참여·당일 가입 확인 요청</h3><p class="hint">아래 요청은 참석 확정이 아닙니다. 실제 위임 또는 정회원 가입 완료 여부를 별도로 검증해야 합니다.</p><button id="specialQueueRefresh">확인 요청 목록 조회</button>'
 +(specialQueue===null?'':specialQueue.length?specialQueue.map(q=>'<p class="notice">'+E(specialType(q.kind))+' · '+E(q.store)+' · '+E(q.name)+' · '+E(q.phoneMasked)+' · 확인 대기</p>'+newMemberReceiptControls(q)).join(''):'<p>확인 대기 요청이 없습니다.</p>');
}

function signup(){const p=s.published;
 if(!rosterEnabled()&&!rosterPaused())return legacySignup();
 if(!p)return '<h2>참가신청</h2>'+notPublished;
 if(!authenticated)return '<h2>참가신청</h2><p>'+DAY+' 15:00~16:00 · '+venueText(p)+'</p><p>참여 신청은 에코디 통합 로그인 후 할 수 있습니다.</p><p><a class="action" href="'+E(P.loginUrl({selectProvider:true}))+'">로그인 방법 선택</a></p>'+participantNotice;
 if(s.role==='unverified'&&!rosterEnabled()&&!rosterPaused())return '<h2>참가신청</h2><p>통합 신원 확인이 필요합니다. 「회원·가입」 메뉴에서 정회원 신청을 먼저 진행해 주세요.</p>';
 const record=officer()?s.ownAttendance:s.attendance;const a=record&&record.revision===p.revision?record:null;
 const status=a?(a.choice==='참석'?(a.approved?'참석 신청 완료':'참석 신청 접수 · 임원 확인 대기'):'불참으로 응답'):'아직 신청하지 않았습니다';
 return '<h2>참가신청</h2><p>'+DAY+' 15:00~16:00 · '+venueText(p)+'</p><p class="status">내 신청 상태: <strong>'+E(status)+'</strong>'+(a?.present?' · 출석 확인':'')+(a?.paid?' · 기념품 전달 완료':'')+'</p>'
  +participantNotice
  +(rosterPaused()?'<p class="notice">정회원 확인 서비스가 일시 중지되었습니다. 기존 신청 내역은 보존되며 신청 변경은 재개 후 가능합니다.</p>':rosterEnabled()?rosterSignup(a):((s.role==='guest'?'<p class="hint">상권 관계자 신청은 임원 확인 후 확정됩니다.</p>':'')
  +(a?.present?'':'<form id="rsvp" class="rsvp"><label class="choice"><input type="radio" name="choice" value="참석" required '+(a?.choice==='참석'?'checked':'')+'> 참석합니다</label><label class="choice"><input type="radio" name="choice" value="불참" '+(a?.choice==='불참'?'checked':'')+'> 참석하기 어렵습니다</label><button class="primary">'+(a?'신청 변경':'신청하기')+'</button></form>')))
  +(rosterEnabled()?specialPanel(a):'')
  +'<p class="hint">신청은 총회 전까지 변경할 수 있습니다. 실제 참석자에게 기념품(쓰레기봉투 50L 1묶음)을 드립니다.</p>';
}
function legacySignup(){const p=s.published;
 if(!p)return '<h2>참가신청</h2>'+notPublished;
 if(!authenticated||s.role==='unverified'||s.role==='anonymous')return publicSignup(p);
 const record=officer()?s.ownAttendance:s.attendance;const a=record&&record.revision===p.revision?record:null;
 const status=a?(a.choice==='참석'?(a.approved?'참석 신청 완료':'참석 신청 접수 · 임원 확인 대기'):'불참으로 응답'):'아직 신청하지 않았습니다';
 return '<h2>참가신청</h2><p>'+DAY+' 15:00~16:00 · '+venueText(p)+'</p><p class="status">내 신청 상태: <strong>'+E(status)+'</strong>'+(a?.present?' · 출석 확인':'')+(a?.paid?' · 기념품 전달 완료':'')+'</p>'
  +(s.role==='guest'?'<p class="hint">상권 관계자 신청은 임원 확인 후 확정됩니다.</p>':'')
  +(a?.present?'':'<form id="rsvp" class="rsvp"><label>상호<input name="store" maxlength="60" autocomplete="organization" value="'+E(a?.store||'')+'" placeholder="참석 시 필수"></label><label>이름<input name="name" maxlength="30" autocomplete="name" value="'+E(a?.name||'')+'" placeholder="참석 시 필수"></label><label class="choice"><input type="radio" name="choice" value="참석" required '+(a?.choice==='참석'?'checked':'')+'> 참석합니다</label><label class="choice"><input type="radio" name="choice" value="불참" '+(a?.choice==='불참'?'checked':'')+'> 참석하기 어렵습니다</label><button class="primary">'+(a?'신청 변경':'신청하기')+'</button></form>')
  +'<p class="hint">신청은 총회 전까지 변경할 수 있습니다. 실제 참석한 정회원에게 기념품(쓰레기봉투 50L 1묶음)을 드립니다.</p>';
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
const ATT_STATES=[['pending','확인 대기'],['confirmed','신청 확정'],['present','출석'],['gift','기념품 전달']];
const attState=a=>a.paid?'gift':a.present?'present':a.approved?'confirmed':'pending';
const giftDue=h=>Boolean(h&&h.a&&h.a.present&&!h.a.paid);
const attLabel=k=>(ATT_STATES.find(x=>x[0]===k)||[,''])[1];
// 2026-12-09 회장 요청: 참석관리와 참석자 명단을 하나로. 상인회 정회원 전체 명단(원본 시트)을 기준으로
// 참석 신청 여부를 한 줄씩 표시하고, 신청자는 상태·상호·이름을 그 자리에서 관리한다. 명단 밖 신청자(임원·관계자·비로그인)는 아래에 붙인다.
let memberList=null,memberListError='',attFilter='all';
const MEMBERS_URL=(location.hostname==='ekodi.kr'?'':'https://ekodi.kr')+'/storage/api/control/storage/google/cheonggye-members';
const normKey=v=>String(v||'').replace(/\s+/g,'').replace(/[()·.\-]/g,'').toLowerCase();
// 정회원 명단 원본(구글 시트): 26년 탭 = 회비 장부(연락처 칸 없음), 웹관리 탭 = 사이트 사본 + 연락처(H)·확인메모(I).
const MEMBER_SHEET='https://docs.google.com/spreadsheets/d/1NNYUFgkle_vzSvR-HWM6EVhvfd5qdgJmF2ZYbK9gtlo/edit';
async function loadMembers(){if(memberList||memberListError==='loading')return;memberListError='loading';
 try{const token=P.sessionToken?await P.sessionToken():null;if(!token)throw Error('no_token');
  const r=await fetch(MEMBERS_URL,{headers:{authorization:'Bearer '+token},cache:'no-store'});const d=await r.json().catch(()=>({}));
  if(!r.ok||!Array.isArray(d.members))throw Error(d.error||('HTTP '+r.status));
  memberList=d.members.map(m=>({no:m.no,store:m.store||'',name:m.name||'',category:m.category||'',phone:m.phone||'',raw:m}));memberListError='';}
 catch(e){memberList=[];memberListError=String(e?.message||'명단을 불러오지 못했습니다');}
 if(active==='참석관리')render();}
// 2026-12-09 회장 요청: 화면의 명부를 인쇄 양식 그대로(연번·상호·성명·연락처·신청·본인·위임·기념품), 서명 칸은 인쇄할 때만.
// 출석은 본인 / 위임 체크로 구분(서버 attendance_set mode → presentMode). 관리 칸(✎·상태 선택·선택 체크)은 화면에서만.
const modeOf=a=>a&&a.present?(a.presentMode==='proxy'?'proxy':'self'):'';
async function setOne(person,fields,ok){if(busy)return false;busy=true;document.querySelectorAll('#content input,#content select,#content button').forEach(b=>b.disabled=true);
 try{const next=await P.rpc('cgma_assembly_2026_attendance_set',{p:{person,...fields,revision:s.revision}},{auth:true});if(!next?.role)throw Error('invalid_response');s=next;busy=false;render();$('message').textContent=ok;return true;}
 catch(e){busy=false;render();$('message').textContent=attMsg(String(e?.message||''));return false;}}
// 본인/위임 체크: 체크하면 그 방식으로 출석, 같은 칸을 풀면 출석 취소(신청 확정으로).
function setPresence(person,mode,on){const a=s.attendance?.[person];if(!a)return;const cur=modeOf(a),who=(a.store?a.store+' · ':'')+(a.name||'');
 if(on)return a.present?setOne(person,{mode},who+' '+(mode==='proxy'?'대리':'본인')+' 출석으로 바꿨습니다.'):setOne(person,{status:'present',mode},who+' '+(mode==='proxy'?'대리':'본인')+' 출석을 체크했습니다.');
 if(cur===mode)return setOne(person,{status:'confirmed'},who+' 출석을 취소했습니다.');}
const findAttendance=(store,name)=>Object.entries(s.attendance||{}).find(([,a])=>a.choice==='참석'&&a.revision===s.published?.revision&&normKey(a.store)===normKey(store)&&normKey(a.name)===normKey(name))?.[0];
function attendanceSheet(members,extra){const keyName=x=>x.r.name||x.a.name||'',keyStore=x=>x.r.store||x.a.store||'';
 // 중복 표시: 같은 사람의 다른 신청 건(신청 상호·역할) + 「합치기」(첫 신청을 남기고 상호·이름은 정회원 명단 기준으로).
 const dupHtml=(hit,dups,m)=>dups.length?' <span class="dup np" title="'+E(dups.map(d=>(keyStore(d)||'상호 없음')+' · '+(keyName(d)||'이름 없음')).join(' / '))+'">중복 '+dups.length+'</span><button type="button" class="att-merge np" data-merge-keep="'+E(hit.person)+'" data-merge-drop="'+E(dups.map(d=>d.person).join(','))+'"'+(m?' data-merge-store="'+E(m.store)+'" data-merge-name="'+E(m.name)+'"':'')+'>합치기</button>':'';
 const p=s.published||{};const tel=v=>hasPhone(v)?' <a class="tel" href="tel:'+E(String(v).split('/')[0].replace(/[^0-9+]/g,''))+'">'+E(v)+'</a>':v===undefined?'':' <small class="nophone">연락처 '+(String(v||'').trim()?E(v):'없음')+'</small>';
 const opts=cur=>ATT_STATES.map(([k,l])=>'<option value="'+k+'"'+(k===cur?' selected':'')+'>'+l+'</option>').join('');
 const roleLabel=a=>a.role==='guest'?'관계자':a.role==='proxy'?'대신 등록':a.role==='public'?'비로그인':a.role==='officer'?'임원':'정회원';
 const box=(attrs,checked,label,dis)=>'<input type="checkbox" '+attrs+(checked?' checked':'')+(dis?' disabled':'')+' aria-label="'+E(label)+'">';
 const reg=(hit,no,phone,sub,more,m)=>{const {person,a,r}=hit;const st=attState(a),md=modeOf(a),own=r.store||a.store||'',ownName=r.name||a.name||'',store=own||(m?m.store:''),name=ownName||(m?m.name:'이름 미입력'),listNote=m&&(normKey(own)&&normKey(own)!==normKey(m.store)||normKey(ownName)&&normKey(ownName)!==normKey(m.name))?'<small class="np" title="정회원 명단 표기">명단: '+E(m.store+' · '+m.name)+'</small> <button type="button" class="att-sync" data-member-sync="'+E(m.no)+'" data-sync-person="'+E(person)+'" title="신청의 상호·성명을 정회원 명단에 반영">명단에 반영</button> ':'';
  if(rosterEditing===person)return '<tr class="roster-edit" data-roster-person="'+E(person)+'"><td class="no">'+E(no)+'</td><td><input name="store" maxlength="60" value="'+E(store)+'" placeholder="상호" aria-label="상호"></td><td><input name="name" maxlength="40" value="'+E(name==='이름 미입력'?'':name)+'" placeholder="이름" aria-label="이름"></td><td colspan="4"><button type="button" class="primary" data-roster-save>저장</button> <button type="button" data-roster-cancel>취소</button></td><td class="sign"></td><td class="np"></td></tr>';
  return '<tr data-state="'+st+'"'+(m?' data-member-row="'+E(m.no)+'"':'')+'><td class="no">'+E(no)+'</td><td class="c-store">'+(store?E(store):'<span class="muted">미입력</span>')+'</td><td class="c-name"><b>'+E(name)+'</b>'+tel(phone)+'</td>'
   +'<td class="c-box">'+box('data-mode-person="'+E(person)+'" data-mode="self"',md==='self',name+' 본인 출석')+'</td>'
   +'<td class="c-box">'+box('data-mode-person="'+E(person)+'" data-mode="proxy"',md==='proxy',name+' 대리 출석')+'</td>'
   +'<td class="c-box">'+box('data-gift-person="'+E(person)+'"',a.paid,name+' 기념품 전달')+'</td>'
   +'<td class="c-apply"><span class="po">'+(a.approved?'신청':'대기')+'</span><select class="att-set np st-'+st+'" data-set-person="'+E(person)+'" aria-label="'+E(name)+' 상태">'+opts(st)+'</select></td>'
   +'<td class="sign"></td>'
   +'<td class="c-tools np">'+(sub?'<small class="role">'+E(sub)+'</small> ':'')+listNote+(more||'')+(m?'<button type="button" class="att-edit" data-member-edit="'+E(m.no)+'" title="정회원 정보 수정(상호·성명·연락처)" aria-label="정회원 정보 수정">✎</button>':'<button type="button" class="att-edit" data-roster-edit="'+E(person)+'" title="상호·이름 수정" aria-label="상호·이름 수정">✎</button>')+box('class="pick" data-pick="'+E(person)+'"',false,name+' 선택')+'</td></tr>';};
 const none=x=>'<tr class="is-none" data-member-row="'+E(x.m.no)+'"><td class="no">'+E(x.m.no)+'</td><td class="c-store">'+E(x.m.store)+'</td><td class="c-name"><b>'+E(x.m.name)+'</b>'+tel(x.m.phone)+'</td>'
   +'<td class="c-box">'+box('data-walkin-store="'+E(x.m.store)+'" data-walkin-name="'+E(x.m.name)+'" data-mode="self"',false,x.m.name+' 본인 출석')+'</td>'
   +'<td class="c-box">'+box('data-walkin-store="'+E(x.m.store)+'" data-walkin-name="'+E(x.m.name)+'" data-mode="proxy"',false,x.m.name+' 대리 출석')+'</td>'
   +'<td class="c-box">'+box('',false,x.m.name+' 기념품',true)+'</td>'
   +'<td class="c-apply"><span class="att-none np">미신청</span><button type="button" class="att-add np" data-add-store="'+E(x.m.store)+'" data-add-name="'+E(x.m.name)+'" title="참석 등록">등록</button></td>'
   +'<td class="sign"></td><td class="c-tools np"><button type="button" class="att-edit" data-member-edit="'+E(x.m.no)+'" title="정회원 정보 수정(상호·성명·연락처)" aria-label="정회원 정보 수정">✎</button></td></tr>';
 // 2026-12-10: 신청 여부와 관계없이 명부 줄(상호·성명)을 누르거나 ✎ 로 정회원 정보(상호·성명·연락처)를 바로 고친다 → 정회원 명단(구글 시트)에 저장.
 const memberEdit=x=>'<tr class="member-edit" data-member-no="'+E(x.m.no)+'" data-hit-person="'+E(x.hit?.person||'')+'"><td class="no">'+E(x.m.no)+'</td><td><input name="store" maxlength="60" value="'+E(x.m.store)+'" placeholder="상호" aria-label="상호"></td><td><input name="name" maxlength="40" value="'+E(x.m.name)+'" placeholder="성명" aria-label="성명"><input name="phone" maxlength="30" inputmode="tel" value="'+E(x.m.phone)+'" placeholder="연락처" aria-label="연락처"></td><td colspan="4"><button type="button" class="primary" data-member-save>저장</button> <button type="button" data-member-cancel>취소</button></td><td class="sign"></td><td class="np"></td></tr>';
 const dupOnly=attFilter==='dup',phoneOnly=attFilter==='phone',giftOnly=attFilter==='nogift';const rows=members.filter(x=>(!dupOnly||x.dups.length)&&(!phoneOnly||!hasPhone(x.m.phone))&&(!giftOnly||giftDue(x.hit))).map(x=>memberEditing===x.m.no?memberEdit(x):x.hit?(attFilter==='no'?'':reg(x.hit,x.m.no,x.m.phone,x.hit.a.role&&x.hit.a.role!=='member'?roleLabel(x.hit.a):'',dupHtml(x.hit,x.dups,x.m),x.m)):(attFilter==='yes'?'':none(x))).join('')
  +(extra.length&&attFilter!=='no'&&!phoneOnly&&(!dupOnly||extra.some(g=>g.dups.length))&&(!giftOnly||extra.some(g=>giftDue(g.hit)))?'<tr class="att-extra"><th colspan="9" scope="rowgroup">정회원 명단 밖 신청 '+extra.length+'명</th></tr>'+extra.filter(g=>(!dupOnly||g.dups.length)&&(!giftOnly||giftDue(g.hit))).map((g,i)=>reg(g.hit,'밖'+(i+1),undefined,roleLabel(g.hit.a),dupHtml(g.hit,g.dups,null))).join(''):'')
  +Array.from({length:8},()=>'<tr class="po blank"><td></td><td></td><td></td><td>☐</td><td>☐</td><td>☐</td><td>현장</td><td class="sign"></td><td class="np"></td></tr>').join('');
 return '<section id="attSheet" class="att-sheet"><div class="po sheet-title"><h1>'+E(p.title||'청계면상인회 정기총회')+' 참석자 명부</h1><p>'+E(DAY)+' 15:00~16:00 · '+venueText(p)+' · 정회원 '+members.length+'명 · 참석 신청 '+(members.filter(x=>x.hit).length+extra.length)+'명 · 출력 '+E(new Date().toLocaleString('ko-KR'))+'</p></div>'
  +'<div class="table-wrap att-wrap"><table class="att-table"><thead><tr><th class="no" scope="col">연번</th><th scope="col">상호</th><th scope="col">성명 · 연락처</th><th class="c-box" scope="col">본인</th><th class="c-box" scope="col">대리</th><th class="c-box" scope="col">기념품</th><th scope="col">신청</th><th class="sign" scope="col">서명</th><th class="np" scope="col">관리</th></tr></thead><tbody>'
  +rows+'</tbody></table></div><p class="po foot">출석: ☑본인 / ☑대리 · 기념품: '+E(GIFT)+'</p></section>';}
// 중복 신청 합치기: 첫 신청(keep)을 남기고 나머지(drop)를 지운다. 출석·기념품·확정은 어느 쪽이든 있던 쪽을 이어받는다(서버 cgma_assembly_2026_attendance_merge).
// 2026-12-10 회장 요청: 상호나 대표자명이 같거나 비슷한 신청은 「같은 사람 후보」로 보여 주고, 임원이 확인한 뒤 합치기·연결.
// 정확히 같은 경우는 위에서 자동으로 묶이고, 여기서는 명단 밖 신청만 후보로 찾는다(자동 합치기 없음, 버튼마다 확인 창).
// 비슷한 상호: 줄임말(토굽사 ↔ 토스트굽는사람들, 세븐도림 ↔ 세븐일레븐무안도림점) = 첫 글자가 같고 짧은 쪽(3자 이상) 글자가 긴 쪽에 순서대로 들어 있음.
// 이름은 숫자·기호를 빼고 비교(「박지연 010」 ↔ 박지연). 「다른 사람」을 누른 짝은 이 화면에서 숨긴다.
const nameKey=v=>normKey(String(v||'').replace(/[0-9\-+().\s]/g,''));
const storeLike=(a,b)=>{a=normKey(a);b=normKey(b);if(!a||!b)return false;if(a===b)return true;const [x,y]=a.length<=b.length?[a,b]:[b,a];if(x.length<3||x[0]!==y[0])return false;let i=0;for(const ch of y){if(ch===x[i])i++;if(i===x.length)return true;}return false;};
// 브라우저 저장소는 쓰지 않는다(총회 페이지 규칙). 「다른 사람」은 이 화면을 연 동안만 숨긴다.
const NOT_SAME=new Set();const notSame=()=>NOT_SAME;
const pairId=(a,b)=>[a,b].sort().join('|');
// 남길 신청: 본인 계정으로 한 신청 > 본인 공개 신청 > 임원 대신 등록, 같으면 먼저 들어온 것.
const keepRank=x=>({officer:0,member:0,guest:1,public:2,proxy:3}[x.a.role]??2);
const keepOrder=(x,y)=>keepRank(x)-keepRank(y)||((x.a.at||'0')<(y.a.at||'0')?-1:1);
function sameCandidates(members,extraGroups){const skip=notSame(),out=[];const st=x=>x.r.store||x.a.store||'',nmv=x=>x.r.name||x.a.name||'';
 extraGroups.forEach((g,i)=>{const x=g.hit;const why=(store,name)=>[normKey(st(x))&&normKey(st(x))===normKey(store)?'상호 같음':storeLike(st(x),store)?'상호 비슷':'',nameKey(nmv(x))&&nameKey(nmv(x))===nameKey(name)?'대표자명 같음':'',!st(x)&&nameKey(nmv(x))&&nameKey(nmv(x))===nameKey(store)?'이름 칸에 상호':''].filter(Boolean);
  extraGroups.forEach((h,j)=>{if(j<=i)return;const w=why(st(h.hit),nmv(h.hit));if(w.length&&!skip.has(pairId(x.person,h.hit.person)))out.push({kind:'merge',why:w,a:{label:'밖'+(i+1),x},b:{label:'밖'+(j+1),x:h.hit}});});
  members.forEach(mm=>{const w=why(mm.m.store,mm.m.name);if(!w.length||skip.has(pairId(x.person,'m'+mm.m.no)))return;out.push({kind:'link',why:w,a:{label:'밖'+(i+1),x},m:mm.m,hit:mm.hit});});});
 return out;}
function suggestBox(list){if(!list.length)return '';const lab=x=>E((x.r.store||x.a.store||'상호 없음')+' · '+(x.r.name||x.a.name||'이름 없음'));
 return '<div class="att-suggest"><b>같은 사람 후보 '+list.length+'건</b> <small>상호나 대표자명이 같거나 비슷합니다. 확인 후 합치세요.</small><ul>'+list.map(c=>{
  if(c.kind==='merge'){const [k,d]=[c.a.x,c.b.x].sort(keepOrder);return '<li><span class="why">'+E(c.why.join(' · '))+'</span> '+E(c.a.label)+' '+lab(c.a.x)+' ↔ '+E(c.b.label)+' '+lab(c.b.x)
   +' <button type="button" class="att-merge" data-merge-keep="'+E(k.person)+'" data-merge-drop="'+E(d.person)+'" data-merge-label="'+lab(c.a.x)+' ↔ '+lab(c.b.x)+'">합치기</button><button type="button" class="att-notsame" data-not-same="'+E(pairId(c.a.x.person,c.b.x.person))+'">다른 사람</button></li>';}
  const target='정회원 '+E(c.m.no)+' '+E(c.m.store+' · '+c.m.name);
  const act=c.hit?(()=>{const [k,d]=[c.hit,c.a.x].sort(keepOrder);return '<button type="button" class="att-merge" data-merge-keep="'+E(k.person)+'" data-merge-drop="'+E(d.person)+'" data-merge-store="'+E(c.m.store)+'" data-merge-name="'+E(c.m.name)+'" data-merge-label="'+lab(c.a.x)+' ↔ '+target+'">합치기</button>';})()
   :'<button type="button" class="att-merge" data-link-person="'+E(c.a.x.person)+'" data-link-store="'+E(c.m.store)+'" data-link-name="'+E(c.m.name)+'">정회원으로 연결</button>';
  return '<li><span class="why">'+E(c.why.join(' · '))+'</span> '+E(c.a.label)+' '+lab(c.a.x)+' ↔ '+target+(c.hit?' <small>(이미 신청 있음)</small>':'')+' '+act+'<button type="button" class="att-notsame" data-not-same="'+E(pairId(c.a.x.person,'m'+c.m.no))+'">다른 사람</button></li>';}).join('')+'</ul></div>';}
// 정회원 정보 저장: 정회원 명단(구글 시트, 저장소 API PUT /cheonggye-members/{no}). 참석 신청이 연결돼 있으면 신청의 상호·이름도 같이 맞춘다.
// 연락처로 볼 수 있는 값(숫자 9자리 이상)만 전화 링크. 「확인필요」·빈칸은 흐리게 표시하고 「연락처 확인」 모아보기에 넣는다.
const hasPhone=v=>String(v||'').replace(/[^0-9]/g,'').length>=9;
// 참석 신청에서 고친 상호·성명을 정회원 명단(구글 시트)에도 반영. 연락처는 그대로.
async function syncMember(no,person){const m=(memberList||[]).find(x=>Number(x.no)===Number(no)),a=s.attendance?.[person];if(!m||!a||busy)return;
 const store=(a.store||m.store).trim(),name=(a.name||m.name).trim();
 if(!confirm('정회원 명단 '+no+'번을 고칠까요?\n'+m.store+' · '+m.name+'  →  '+store+' · '+name+'\n(원본 장부와 웹관리 탭에 함께 저장됩니다)'))return;
 busy=true;$('message').textContent='정회원 명단에 반영 중…';
 try{await putMember(m,{store,name,phone:m.phone});busy=false;render();$('message').textContent='정회원 명단 '+no+'번을 「'+store+' · '+name+'」으로 고쳤습니다.';}
 catch(e){busy=false;render();$('message').textContent=memberErr(e);}}
const memberErr=e=>{const msg=String(e?.message||'');return msg==='forbidden'||msg==='no_token'?'정회원 명단을 고칠 권한이 없습니다. 상인회 관리자 계정으로 로그인해 주세요.':'정회원 명단에 저장하지 못했습니다('+msg+').';};
async function putMember(m,{store,name,phone}){const raw=m.raw||{};const token=P.sessionToken?await P.sessionToken():null;if(!token)throw Error('no_token');
 const r=await fetch(MEMBERS_URL+'/'+m.no,{method:'PUT',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({joinedAt:raw.joinedAt,category:raw.category,amount:raw.amount,note:raw.note||'',year:raw.year||'',store,name,phone})});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(r.status===401||r.status===403?'forbidden':(d.error||('HTTP '+r.status)));
 Object.assign(m,{store,name,phone,raw:{...raw,store,name,phone}});}
async function saveMember(row){if(busy)return;const no=Number(row.dataset.memberNo),m=(memberList||[]).find(x=>Number(x.no)===no);if(!m)return;
 const store=row.querySelector('[name=store]').value.trim(),name=row.querySelector('[name=name]').value.trim(),phone=row.querySelector('[name=phone]').value.trim();
 if(!store||!name){$('message').textContent='상호와 성명을 입력해 주세요.';return}
 busy=true;row.querySelectorAll('input,button').forEach(b=>b.disabled=true);$('message').textContent='정회원 명단에 저장 중…';
 try{await putMember(m,{store,name,phone});busy=false;memberEditing=null;
  const hit=row.dataset.hitPerson,a=hit&&s.attendance?.[hit];
  if(a&&(normKey(a.store)!==normKey(store)||normKey(a.name)!==normKey(name))){await setOne(hit,{store,name},'정회원 정보를 고치고 참석 신청도 「'+store+' · '+name+'」으로 맞췄습니다.');return;}
  render();$('message').textContent='정회원 '+no+' '+store+' · '+name+' 정보를 저장했습니다.';}
 catch(e){busy=false;render();const msg=String(e?.message||'');$('message').textContent=msg==='forbidden'||msg==='no_token'?'정회원 명단을 고칠 권한이 없습니다. 상인회 관리자 계정으로 로그인해 주세요.':'정회원 명단에 저장하지 못했습니다('+msg+').';}}
async function linkMember(person,store,name){const a=s.attendance?.[person];const from=((a?.store||'상호 없음')+' · '+(a?.name||'이름 없음'));
 if(!confirm(from+' 신청을 정회원 「'+store+' · '+name+'」 과 같은 사람으로 연결할까요?\n상호·이름이 정회원 명단 표기로 바뀝니다.'))return;
 await setOne(person,{store,name},from+' → '+store+' · '+name+' 으로 연결했습니다.');}
async function mergeAttendance(keep,drops,store,name,label){if(busy||!drops.length)return;const who=(store?store+' · ':'')+(name||'');
 if(!confirm(label?label+'\n같은 사람으로 보고 합칠까요? 한 건만 남고'+(name?' 상호·이름은 「'+who+'」로 맞춰집니다.':' 남는 신청: '+(s.attendance?.[keep]?.store||'')+' · '+(s.attendance?.[keep]?.name||'')):(who||'이 신청자')+'의 중복 신청 '+drops.length+'건을 합칠까요? 먼저 들어온 신청 하나만 남습니다.'))return;
 for(const drop of drops){const ok=await setOneRpc('cgma_assembly_2026_attendance_merge',{keep,drop,...(name?{store:store||'',name}:{})});if(!ok)return;}
 $('message').textContent=who+' 중복 신청을 하나로 합쳤습니다.';}
async function setOneRpc(fn,fields){if(busy)return false;busy=true;try{const next=await P.rpc(fn,{p:{...fields,revision:s.revision}},{auth:true});if(!next?.role)throw Error('invalid_response');s=next;busy=false;render();return true;}
 catch(e){busy=false;render();$('message').textContent=attMsg(String(e?.message||''));return false;}}
// 임원이 정회원·당일 방문자를 대신 참석 등록(즉시 '신청 확정'). 같은 상호·이름 중복은 서버가 막는다.
// presence(본인/위임)를 함께 주면 등록 직후 그 방식으로 출석까지 체크(총회 당일 현장 도착자).
async function addAttendance(store,name,presence){if(busy)return;busy=true;$('message').textContent=(store?store+' · ':'')+name+' 참석 등록 중…';
 try{const next=await P.rpc('cgma_assembly_2026_attendance_add',{p:{store,name,revision:s.revision}},{auth:true});if(!next?.role)throw Error('invalid_response');s=next;busy=false;
  if(presence){const person=findAttendance(store,name);if(person){await setOne(person,{status:'present',mode:presence},(store?store+' · ':'')+name+' 님을 등록하고 '+(presence==='proxy'?'대리':'본인')+' 출석을 체크했습니다.');return;}}
  render();$('message').textContent=(store?store+' · ':'')+name+' 님을 참석으로 등록했습니다.';}
 catch(e){busy=false;render();$('message').textContent=attMsg(String(e?.message||''));}}
function attendance(){const rev=s.published?.revision;if(rev==null)return '<h2>참석관리</h2><p>공개 후 참가 신청이 시작됩니다.</p>';
 if(memberList===null){loadMembers();}
 const current=Object.entries(s.attendance||{}).filter(([,a])=>a.revision===rev);const yes=current.filter(([,a])=>a.choice==='참석');
 const no=new Set(current.filter(([,a])=>a.choice!=='참석').map(([p])=>p));
 const present=yes.filter(([,a])=>a.present).length,proxy=yes.filter(([,a])=>modeOf(a)==='proxy').length,paid=yes.filter(([,a])=>a.paid).length,pending=yes.filter(([,a])=>!a.approved).length;
 const opts=cur=>ATT_STATES.map(([k,l])=>'<option value="'+k+'"'+(k===cur?' selected':'')+'>'+l+'</option>').join('');
 const rosterOf=person=>(s.roster||[]).find(x=>x.person===person)||{};
 const att=yes.map(([person,a])=>({person,a,r:rosterOf(person)}));
 // 2026-12-09 중복 정리: 정회원 한 명에 신청이 여러 건이면(본인 신청 + 임원 대신 등록, 상호를 다르게 적은 신청) 한 줄로 묶고 「합치기」로 정리.
 // 맞추는 순서: ① 상호+이름 일치 ② 이름이 정회원 명단에 한 명뿐이면 상호가 달라도 같은 사람(신청 상호는 작게 표시).
 const nm=x=>normKey(x.r.name||x.a.name),sk=x=>normKey(x.r.store||x.a.store);const nameCount=new Map();(memberList||[]).forEach(m=>nameCount.set(normKey(m.name),(nameCount.get(normKey(m.name))||0)+1));
 const byNo=new Map();const memberOf=x=>{if(!nm(x))return null;const exact=(memberList||[]).find(m=>normKey(m.name)===nm(x)&&normKey(m.store)===sk(x));if(exact)return exact;if(nameCount.get(nm(x))===1)return (memberList||[]).find(m=>normKey(m.name)===nm(x));return null;};
 const extra=[];att.forEach(x=>{const m=memberOf(x);if(m){if(!byNo.has(m))byNo.set(m,[]);byNo.get(m).push(x);}else extra.push(x);});
 const atOf=x=>x.a.at||x.r.at||'9999';
 const members=(memberList||[]).map(m=>{const hits=(byNo.get(m)||[]).sort((x,y)=>atOf(x)<atOf(y)?-1:1);return {m,hit:hits[0]||null,dups:hits.slice(1)};});
 // 명단 밖 신청끼리도 같은 이름이면 묶는다(이름 없는 신청은 그대로).
 const extraGroups=[];extra.sort((x,y)=>atOf(x)<atOf(y)?-1:1).forEach(x=>{const g=nm(x)&&extraGroups.find(g=>nm(g.hit)===nm(x)&&(!sk(g.hit)||!sk(x)||sk(g.hit)===sk(x)));if(g)g.dups.push(x);else extraGroups.push({hit:x,dups:[]});});
 const suggestions=sameCandidates(members,extraGroups);
 const dupCount=members.reduce((n,x)=>n+x.dups.length,0)+extraGroups.reduce((n,g)=>n+g.dups.length,0);
 const signed=members.filter(x=>x.hit).length+extraGroups.length,unsigned=members.filter(x=>!x.hit).length;
 if(attFilter==='dup'&&!dupCount)attFilter='all';
 const noPhone=members.filter(x=>!hasPhone(x.m.phone)).length;if(attFilter==='phone'&&!noPhone)attFilter='all';
 // 2026-12-15 회장 요청: 기념품은 총회를 마치고 지급 — 출석했는데 아직 기념품을 안 받은 사람만 모아 보고 바로 체크.
 const giftDueCount=members.filter(x=>giftDue(x.hit)).length+extraGroups.filter(g=>giftDue(g.hit)).length;if(attFilter==='nogift'&&!giftDueCount)attFilter='all';
 const chips=[['all','전체',members.length+extraGroups.length],['yes','신청',signed],['no','미신청',unsigned]].concat(dupCount?[['dup','중복',dupCount]]:[]).concat(noPhone?[['phone','연락처 확인',noPhone]]:[]).concat(giftDueCount?[['nogift','기념품 미지급',giftDueCount]]:[]).map(([k,l,n])=>'<button type="button" class="att-chip'+(attFilter===k?' active':'')+'" data-att-filter="'+k+'">'+l+' <b>'+n+'</b></button>').join('');
 return '<h2>참석관리 <small class="muted">정회원 명단 기준</small></h2><p class="att-source np">정회원 명단 원본: <a href="'+MEMBER_SHEET+'#gid=1705538431" target="_blank" rel="noopener">📄 26년 회비 장부</a> · <a href="'+MEMBER_SHEET+'#gid=1470113750" target="_blank" rel="noopener">📇 웹관리(연락처)</a></p><div class="counts"><span>정회원<b>'+(memberList?memberList.length:'…')+'</b></span><span>참석 신청<b>'+signed+'</b>'+(dupCount?'<small class="dup-note">중복 '+dupCount+'건</small>':'')+'</span><span>확인 대기<b>'+pending+'</b></span><span>불참<b>'+no.size+'</b></span><span>출석<b>'+present+'</b></span><span>대리<b>'+proxy+'</b></span><span>기념품<b>'+paid+'</b></span></div>'
  +qrPanel()
  +'<div class="att-chips">'+chips+'<button type="button" class="att-print" id="attPrint">🖨 현장 명부 인쇄</button></div>'
  +(yes.length?'<div class="bulk"><span>선택한 사람을</span><select id="bulkAction" aria-label="일괄 변경할 상태">'+opts('confirmed')+'</select><button type="button" id="bulkApply" class="primary">(으)로 일괄 변경</button><small id="pickCount">0명 선택</small><label class="bulk-all">전체 선택 <input type="checkbox" id="pickAll"></label></div>':'')
  +(memberList===null?'<p class="hint">정회원 명단을 불러오는 중입니다…</p>':memberListError?'<p class="notice">정회원 명단을 불러오지 못했습니다('+E(memberListError)+'). 참석 신청자만 표시합니다.</p>':'')
  +suggestBox(suggestions)+attendanceSheet(members,extraGroups)
  +'<form class="att-proxy" id="attProxy"><b>명단 밖 대신 등록</b><input name="store" maxlength="60" placeholder="상호" aria-label="상호"><input name="name" maxlength="30" placeholder="이름(필수)" aria-label="이름" required><button type="submit" class="primary">등록</button></form>'
  +(reviewAllowed&&rosterEnabled()?specialAttendanceQueue():'')
   +'<p class="hint">본인·대리 칸을 체크하면 그 방식으로 출석, 다시 풀면 출석 취소 · 미신청 회원도 체크하면 등록과 출석을 한 번에 · 출석·기념품은 총회 당일부터 저장 · 서명 칸은 인쇄할 때만 나옵니다 · ✎ 상호·이름 수정 · 연락처는 상인회 명단(웹관리 탭) 기준.</p>';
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
function draftPayload(extra){const d=s.draft;return {date:'2026-12-17',start:'15:00',end:'16:00',venue:d.venue,venueConfirmed:Boolean(d.venueConfirmed),gift:GIFT,count:Number(d.count),progress:(d.progress||[]).map(x=>({period:x.period,title:x.title,detail:x.detail})),agenda:(d.agenda||[]).filter(a=>typeof a==='object'),host:d.host??HOST_DEFAULT,budgetLines:(d.budgetLines||[]).map(l=>({item:l.item,basis:l.basis,qty:String(l.qty),unit:String(l.unit)})),...extra};}

// Persistent overview contains only general notice fields, never a draft or private material.
function renderOverview(){
 const el=$('overview');const d=s.published;
 if(!d){el.innerHTML='<p class="overview-unpublished">총회 공지는 회장 승인 후 공개됩니다.</p>';return;}
 el.innerHTML='<div class="overview-fact"><span>일시</span><strong>12월 17일(목) · 15:00~16:00</strong></div>'
 +'<div class="overview-fact"><span>장소</span><strong>'+venueText(d)+'</strong></div>'
 +'<div class="overview-fact overview-policy"><span>자료 안내</span><strong>'+(materialGate()?'상세 자료는 정회원 전용':'공개 상태와 권한에 따라 열람')+'</strong></div>';
}
function renderNavigation(sections){
 const tabs=$('tabs'),names=Object.keys(sections),general=names.filter(n=>!['참석관리','준비점검','공개관리','정회원 확인 관리'].includes(n)),management=names.filter(n=>!general.includes(n));
 tabs.replaceChildren();tabs.dataset.count=String(names.length);
 const group=(label,items)=>{
  const block=document.createElement('div');block.className='tab-group';
  const heading=document.createElement('p');heading.className='tab-group-label';heading.textContent=label;block.append(heading);
  const grid=document.createElement('div');grid.className='tab-grid';grid.dataset.count=String(items.length);
  for(const name of items){
   const b=document.createElement('button');b.type='button';b.textContent=name==='회의안건'?AGENDA_TITLE:name;b.dataset.section=name;
   b.setAttribute('aria-pressed',String(active===name));b.setAttribute('aria-controls','content');
   b.onclick=()=>{if(active===name)return;active=name;editMode='';materials=null;if(name==='정회원 확인 관리')reviewQueue=null;
    const u=new URL(location.href);u.searchParams.set('tab',name);history.replaceState(history.state,'',u);$('message').textContent='';render();
    [...$('tabs').querySelectorAll('button')].find(x=>x.dataset.section===name)?.focus({preventScroll:true});
   };grid.append(b);
  }
  block.append(grid);tabs.append(block);
 };
 group('총회 안내',general);if(management.length)group('임원 관리',management);
}
function twice(button,label){
 if(button.dataset.armed==='true'){button.dataset.armed='false';return true;}
 document.querySelectorAll('[data-armed="true"]').forEach(x=>{x.dataset.armed='false';x.textContent=x.dataset.label;});
 button.dataset.label=button.dataset.label||button.textContent;button.dataset.armed='true';button.textContent=label;
 setTimeout(()=>{if(button.isConnected&&button.dataset.armed==='true'){button.dataset.armed='false';button.textContent=button.dataset.label;}},4000);
 return false;
}
const txt=(row,f)=>String(row.querySelector('[data-f="'+f+'"]')?.textContent||'').replace(/\s+/g,' ').trim();
const val=(row,f)=>String(row.querySelector('[data-f="'+f+'"]')?.value||'').trim();
function collectEdit(){
 const rows=list=>[...document.querySelectorAll('[data-list="'+list+'"] [data-row]')];
 if(active==='기본계획')return {venue:txt(document,'venue'),count:Number(val(document,'count')||0),venueConfirmed:Boolean(document.querySelector('[data-f="venueConfirmed"]')?.checked)};
 if(active==='회의안건')return {host:txt(document,'host'),agenda:rows('agenda').map(r=>({time:txt(r,'time'),kind:val(r,'kind')||'진행',title:txt(r,'title'),detail:txt(r,'detail'),owner:txt(r,'owner')})).filter(a=>a.title)};
 if(active==='경과보고')return {progress:rows('progress').map(r=>({period:txt(r,'period'),title:txt(r,'title'),detail:txt(r,'detail')})).filter(a=>a.title)};
 if(active==='예산안')return {budgetLines:rows('budget').map(r=>({item:txt(r,'item'),basis:txt(r,'basis'),qty:String(val(r,'qty')).replace(/[^0-9]/g,'')||'0',unit:String(val(r,'unit')).replace(/[^0-9]/g,'')||'0'})).filter(l=>l.item)};
 return null;
}
function recalcBudget(){let total=0;document.querySelectorAll('[data-list="budget"] [data-row]').forEach(r=>{const a=Number(val(r,'qty')||0)*Number(val(r,'unit')||0);total+=a;const cell=r.querySelector('[data-amount]');if(cell)cell.textContent=won(a);});const t=document.querySelector('[data-total]');if(t)t.textContent=won(total);}
function bindInlineEdit(){
 if($('editStart'))$('editStart').onclick=()=>{editMode=active;$('message').textContent='보이는 내용을 눌러 바로 고친 뒤 아래 「작업본 저장」을 누르세요.';render();document.querySelector('#content [contenteditable]')?.focus();};
 if($('editCancel'))$('editCancel').onclick=()=>{editMode='';$('message').textContent='수정을 취소했습니다.';render();};
 if($('editSave'))$('editSave').onclick=async()=>{const changes=collectEdit();if(!changes)return;
  if(changes.venue!==undefined&&!changes.venue){$('message').textContent='장소를 입력해 주세요.';return;}
  for(const k of ['agenda','progress','budgetLines'])if(changes[k]&&!changes[k].length){$('message').textContent='항목을 하나 이상 입력해 주세요.';return;}
  // 실패하면 화면의 입력 내용을 그대로 두고, 저장되면 보기 화면으로 돌아간다.
  const before=s.revision;const keep=editMode;editMode='';const saved=()=>s.revision!==before;
  editMode=keep;await save('draft',draftPayload(changes),'작업본을 저장했습니다. 회원 화면에는 회장 승인(공개관리) 후 반영됩니다.');
  if(saved()){editMode='';render();$('message').textContent='작업본을 저장했습니다. 회원 화면에는 회장 승인(공개관리) 후 반영됩니다.';}};
 const content=$('content');
 content.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{const list=content.querySelector('[data-list="'+b.dataset.add+'"]');if(!list)return;
  const html=b.dataset.add==='budget'?budgetEditRow({item:'',basis:'',qty:1,unit:0}):b.dataset.add==='agenda'?agendaEditRow({time:'',kind:'진행',title:'',detail:'',owner:''}):'<li data-row>'+ce('period','','period','시기')+'<div>'+ce('title','','title','활동명')+ce('detail','','detail','내용(선택)')+'</div>'+rowTools()+'</li>';
  (list.tBodies?.[0]||list).insertAdjacentHTML('beforeend',html);bindInlineEdit();const last=[...list.querySelectorAll('[data-row]')].pop();last?.querySelector('[contenteditable]')?.focus();});
 content.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{const row=b.closest('[data-row]');const dir=Number(b.dataset.move);const sib=dir<0?row.previousElementSibling:row.nextElementSibling;if(sib)dir<0?sib.before(row):sib.after(row);});
 content.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{if(twice(b,'한 번 더 누르면 삭제')){b.closest('[data-row]').remove();recalcBudget();}});
 content.querySelectorAll('[data-list="budget"] input').forEach(i=>i.oninput=recalcBudget);
 content.querySelectorAll('[contenteditable]').forEach(el=>el.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!el.classList.contains('detail')){e.preventDefault();}});
}
// 준비점검(임원): 현수막·기념품·순서지 등 준비물 점검표 + 기본 규격·예산 + 관련 자료 링크를 한 화면에.
// 체크 상태는 임원끼리 공유(서버 cgma_assembly_2026_prep, 임원만).
let prepChecks=null;
const prepState=()=>Object.fromEntries(Object.entries(prepChecks||{}).map(([k,v])=>[k,Boolean(v?.done)]));
async function loadPrep(){if(prepChecks)return;try{const r=await P.rpc('cgma_assembly_2026_prep',{p_key:null,p_done:null});prepChecks=r?.checklist||{};if(active==='준비점검')render();}catch{prepChecks={};}}
function prepTab(){const d=plan()||{},st=prepState(),n=Math.max(Number(s.attendingCount||0),Number(d.count||0))||40,extra=Math.ceil(n*1.1);
 const venue=E(d.venue||'청계면 도시재생센터'),title=E(d.title||'2026년 제3회 청계면상인회 정기총회');
 const item=(id,label,detail='')=>'<li><label><input type="checkbox" data-prep="'+id+'"'+(st[id]?' checked':'')+'> <span>'+label+'</span></label>'+(detail?'<small>'+detail+'</small>':'')+'</li>';
 const card=(h,specs,checks)=>'<section class="prep-card"><h3>'+h+'</h3>'+(specs?'<dl class="prep-spec">'+specs.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>':'')+'<ul class="prep-check">'+checks.join('')+'</ul></section>';
 const done=Object.values(st).filter(Boolean).length;
 return (prepChecks?'':'<p class="hint">점검 상태를 불러오는 중입니다…</p>')+'<h2>준비 점검표</h2><p class="hint">임원 전용 · 체크하면 임원 모두에게 같이 보입니다. 준비 완료 '+done+'개 · 참석 예상 '+n+'명(여유 포함 '+extra+'부/개)</p>'
 +'<div class="prep-grid">'
 +card('① 현수막',[['권장 규격','실내 무대 상단 <b>4,000×700mm</b> 또는 5,000×700mm · 건물 외벽/게시대는 5,000×900mm (걸 자리 가로 길이를 먼저 실측)'],['문구(안)','<b>'+title+'</b><br>일시 '+DAY+' 15:00 · 장소 '+venue+'<br>주최 청계면상인회'],['글자','제목은 세로의 약 40%(700mm 기준 25~30cm), 보조줄은 그 절반 이하 · 문구는 15자 안팎으로 짧게'],['파일','인쇄소 요구에 맞춰 1/10 크기(예: 400×70mm) AI/PDF, 글자 윤곽선 처리'],['예산(참고)','출력 m당 약 8천원선 + 디자인 1~3만원 → 5m 1장 약 5~8만원 (업체 견적 확인필요)']],
   [item('banner-size','설치 위치 가로 길이 실측'),item('banner-text','문구 확정(행사명·일시·장소·주최)'),item('banner-quote','인쇄소 견적·납기 확인(행사 3일 전 수령)'),item('banner-hang','설치 도구(끈·케이블타이·테이프) 준비')])
 +card('② 참석 기념품',[['품목','쓰레기봉투 50리터 1묶음 (참석 정회원 1인 1묶음)'],['수량','참석 신청 '+Number(s.attendingCount||0)+'명 → 여유 포함 <b>'+extra+'묶음</b> 준비 권장'],['예산','예산안 \'기념품\' 항목 범위 안에서 집행 · 지난 6월 총회 집행 632,000원(환급 410,800원) 참고'],['전달','참석자명단의 \'기념품 전달\' 표시로 중복 지급 방지']],
   [item('gift-count','최종 수량 확정(신청 마감 후)'),item('gift-buy','구입·영수증 보관(수입·지출 관리에 기록)'),item('gift-place','당일 배부 위치·담당자 지정')])
 +card('③ 순서지(회의 자료)',[['규격','A4 1장 양면(또는 A4 접지 A5 4쪽) · 흑백 가능'],['내용','표지(행사명·일시·장소) → 회의 순서 → 경과보고 → 2026년 결산 → 2027년 예산(안) → 안건'],['수량','<b>'+extra+'부</b> (참석 예상 + 10%)'],['예산','자체 출력 시 소모품비(운영비) · 업체 의뢰 시 부당 수백원선(확인필요)']],
   [item('prog-draft','순서·안건 최종 확정'),item('prog-budget','결산·예산 숫자를 수입·지출 관리와 대조'),item('prog-print','출력·접지 완료')])
 +card('④ 현장 운영',null,[item('ops-sign','참석자 명부(서명지)·명찰'),item('ops-av','마이크·음향·노트북/프로젝터 점검'),item('ops-live','라이브방송·사진 촬영 담당 지정'),item('ops-food','다과·식사 준비('+E(d.meal||'계획 확인')+')'),item('ops-proof','통장사본(최종잔액) 출력해 결산 보고에 첨부'),item('ops-seat','좌석 배치·안내 표지')])
 +'</div><section class="prep-card prep-links"><h3>관련 자료 바로가기</h3><ul>'
 +'<li><a href="?tab=예산안">총회 예산안(2026 결산·2027 예산)</a></li><li><a href="?tab=참석관리">참석관리(정회원 명단·참석 신청)</a></li><li><a href="?tab=회의안건">회의안건/순서</a></li><li><a href="?tab=경과보고">경과보고</a></li>'
 +'<li><a href="/cgma/admin/accounting?tab=accounts" target="_blank" rel="noopener">수입·지출 관리 · 통장사본</a></li><li><a href="/cgma/admin/member" target="_blank" rel="noopener">정회원 · 신청 승인</a></li>'
 +'<li><a href="https://foxcg.com/banner-design-guide/" target="_blank" rel="noopener">현수막 규격·파일 만드는 법(참고, 2026)</a></li></ul></section>';}
function render(){
 $('account').replaceChildren();const status=document.createElement('small');
 const grade=chair()?'회장(최고관리자)':officer()?'임원':s.role==='member'?'정회원':s.role==='guest'?'상권 관계자':s.role==='unverified'?'통합 신원 확인 필요':'';
 // 2026-12-09: 「로그인」 글자와 「로그아웃」 버튼이 함께 보여 헷갈린다는 지적 → 로그인 중이면 ● 이름 · 등급 + [로그아웃], 아니면 ○ 비로그인 + [통합 로그인].
 status.className='account-state';status.innerHTML=authenticated?'<span class="on" aria-label="로그인 중">●</span> <b>'+E(myName||'이름 미등록')+'</b> · '+E(grade||'등급 확인 중'):'<span class="off">○ 비로그인</span>';$('account').append(status);
 if(!authenticated){const a=document.createElement('a');a.className='action';a.href=P.loginUrl({selectProvider:true});a.textContent='에코디 통합 로그인';$('account').append(a);}
 else{const b=document.createElement('button');b.textContent='로그아웃';b.onclick=async()=>{try{await P.signOut();location.reload()}catch{$('message').textContent='로그아웃 실패'}};$('account').append(b);}
 const sections=memberView()?{'기본계획':basicPlan,'회의안건':agendaTab,'경과보고':progressTab,'예산안':budgetTab,'참가신청':signup,'출석체크':checkinTab,...(officer()?{'참석관리':attendance,'준비점검':prepTab,'공개관리':publishTab}:{'참석자명단':attendanceRoster})}
  :reportsView()?{'기본계획':basicPlan,'회의안건':agendaTab,'경과보고':progressTab,'예산안':budgetTab,'참가신청':signup,'출석체크':checkinTab}
  :{'기본계획':basicPlan,'회의안건':agendaTab,'참가신청':signup,'출석체크':checkinTab};
 if(reviewAllowed&&rosterEnabled())sections['정회원 확인 관리']=()=>rosterReviewTab()+specialQueuePanel();
 if(!sections[active]){let requested=signupRequested(new URL(location.href).searchParams.get('tab'));if(requested==='참석자명단'&&sections['참석관리'])requested='참석관리';active=sections[requested]?requested:(CHECKIN_CODE?'출석체크':'기본계획');}
renderOverview();renderNavigation(sections);
 $('content').setAttribute('aria-label',active==='회의안건'?AGENDA_TITLE:active);
 $('content').innerHTML=sections[active]();
 bindCheckin();if(active==='참석관리')bindQr();scheduleRefresh();
 const bind=(id,fn)=>{const f=$(id);if(f)f.onsubmit=e=>{e.preventDefault();fn(Object.fromEntries(new FormData(f)));}};
 bindInlineEdit();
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
 if(materialGate()&&(active==='회의안건'||((active==='경과보고'||active==='예산안')&&s.materialsAvailable===true))&&!officer()&&authenticated&&s.published&&!materials&&!materialsBusy)refreshMaterials();
 if($('reviewRefresh'))$('reviewRefresh').onclick=()=>refreshReview();
 document.querySelectorAll('[data-roster-review]').forEach(f=>f.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f));const x=reviewQueue?.items?.[Number(f.dataset.rosterReview)];if(x?.status==='candidate'&&v.attest==='on'&&['in_person','registered_contact'].includes(v.reviewMethod)){f.querySelector('button').disabled=true;refreshReview({personId:x.personId,storeId:x.storeId,version:x.version,reviewMethod:v.reviewMethod});}});
 if(active==='정회원 확인 관리'&&reviewAllowed&&!reviewQueue&&!reviewBusy)refreshReview();
 if($('rosterRefresh'))$('rosterRefresh').onclick=()=>refreshRoster();
 if(active===signupTab&&rosterEnabled()&&authenticated&&!roster&&!rosterBusy)refreshRoster();
 if(active==='준비점검')loadPrep();
 document.querySelectorAll('[data-prep]').forEach(c=>c.onchange=async()=>{c.disabled=true;try{const r=await P.rpc('cgma_assembly_2026_prep',{p_key:c.dataset.prep,p_done:c.checked});prepChecks=r?.checklist||prepChecks;$('message').textContent='';}catch{c.checked=!c.checked;$('message').textContent='점검 상태를 저장하지 못했습니다.';}finally{c.disabled=false}});
 bind('rsvp',v=>{if(rosterEnabled()||rosterPaused())return;if(v.choice==='참석'&&(!String(v.store||'').trim()||!String(v.name||'').trim())){$('message').textContent='참석 신청은 상호와 이름을 입력해 주세요.';return;}save('rsvp',v,'참가 신청을 저장했습니다.');});
 bind('publicRsvp',async v=>{if(busy||rosterEnabled()||rosterPaused())return;busy=true;document.querySelectorAll('#content button').forEach(b=>b.disabled=true);
  try{const r=await P.rpc('cgma_assembly_2026_public_rsvp',{p:{store:String(v.store).trim(),name:String(v.name).trim()}},{auth:false});if(!r?.ok)throw Error('invalid_response');publicDone=r;s.attendingCount=Number(s.attendingCount||0)+1;$('message').textContent='참석 신청이 접수되었습니다.';render();}
  catch(e){const m=String(e?.message||'');$('message').textContent=m.includes('already_registered')?'같은 상호·이름으로 이미 신청되어 있습니다.':m.includes('rsvp_busy')?'신청이 몰리고 있습니다. 잠시 후 다시 시도해 주세요.':m.includes('rsvp_closed')?'참가 신청이 마감되었습니다.':'신청하지 못했습니다. 상호와 이름을 확인한 뒤 다시 시도해 주세요.';}
  finally{busy=false;document.querySelectorAll('#content button').forEach(b=>b.disabled=false);}});
 document.querySelectorAll('[data-budget-view]').forEach(b=>b.onclick=()=>{budgetView=b.dataset.budgetView;const u=new URL(location.href);u.searchParams.set('view',budgetView);history.replaceState(history.state,'',u);render();});
 // 브라우저 팝업(confirm)은 휴대폰·앱 내 브라우저에서 막히므로, 같은 버튼을 한 번 더 눌러 확정한다.
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{if(twice(b,'한 번 더 누르면 저장'))save(b.dataset.action,{person:b.dataset.person,gift:b.dataset.gift})});
 const picks=[...document.querySelectorAll('[data-pick]')];
 const countPicks=()=>{const n=picks.filter(x=>x.checked).length;if($('pickCount'))$('pickCount').textContent=n+'명 선택';if($('pickAll')){$('pickAll').checked=n>0&&n===picks.length;$('pickAll').indeterminate=n>0&&n<picks.length;}};
 picks.forEach(x=>x.onchange=countPicks);
 if($('pickAll'))$('pickAll').onchange=()=>{picks.forEach(x=>x.checked=$('pickAll').checked);countPicks();};
 document.querySelectorAll('[data-add-name]').forEach(b=>b.onclick=()=>{if(twice(b,'한 번 더 누르면 등록'))addAttendance(b.dataset.addStore||'',b.dataset.addName);});
 if($('attProxy'))$('attProxy').onsubmit=e=>{e.preventDefault();const f=e.target;const name=f.name.value.trim();if(!name)return;addAttendance(f.store.value.trim(),name);};
 document.querySelectorAll('[data-mode-person]').forEach(c=>c.onchange=()=>setPresence(c.dataset.modePerson,c.dataset.mode,c.checked));
 document.querySelectorAll('[data-gift-person]').forEach(c=>c.onchange=()=>{const a=s.attendance?.[c.dataset.giftPerson];setOne(c.dataset.giftPerson,{status:c.checked?'gift':'present'},((a?.name)||'')+(c.checked?' 기념품 전달을 체크했습니다.':' 기념품 전달을 취소했습니다.'));});
 document.querySelectorAll('[data-member-edit]').forEach(b=>b.onclick=()=>{memberEditing=Number(b.dataset.memberEdit);rosterEditing=null;render();document.querySelector('.member-edit input')?.focus();});
 document.querySelectorAll('tr[data-member-row] td.c-store, tr[data-member-row] td.c-name').forEach(td=>td.onclick=e=>{if(e.target.closest('a'))return;memberEditing=Number(td.parentElement.dataset.memberRow);rosterEditing=null;render();document.querySelector('.member-edit input')?.focus();});
 document.querySelectorAll('[data-member-sync]').forEach(b=>b.onclick=()=>syncMember(b.dataset.memberSync,b.dataset.syncPerson));
 document.querySelectorAll('[data-member-cancel]').forEach(b=>b.onclick=()=>{memberEditing=null;render();});
 document.querySelectorAll('[data-member-save]').forEach(b=>b.onclick=()=>saveMember(b.closest('tr')));
 document.querySelectorAll('.member-edit input').forEach(i=>i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();saveMember(i.closest('tr'))}else if(e.key==='Escape'){memberEditing=null;render()}});
 document.querySelectorAll('[data-link-person]').forEach(b=>b.onclick=()=>linkMember(b.dataset.linkPerson,b.dataset.linkStore,b.dataset.linkName));
 document.querySelectorAll('[data-not-same]').forEach(b=>b.onclick=()=>{NOT_SAME.add(b.dataset.notSame);render();});
 document.querySelectorAll('[data-merge-keep]').forEach(b=>b.onclick=()=>mergeAttendance(b.dataset.mergeKeep,b.dataset.mergeDrop.split(',').filter(Boolean),b.dataset.mergeStore,b.dataset.mergeName,b.dataset.mergeLabel));
 document.querySelectorAll('[data-walkin-name]').forEach(c=>c.onchange=()=>{if(c.checked)addAttendance(c.dataset.walkinStore||'',c.dataset.walkinName,c.dataset.mode);});
 if($('attPrint'))$('attPrint').onclick=()=>window.print();
 document.querySelectorAll('[data-att-filter]').forEach(b=>b.onclick=()=>{attFilter=b.dataset.attFilter;render();});
 document.querySelectorAll('[data-roster-edit]').forEach(b=>b.onclick=()=>{rosterEditing=b.dataset.rosterEdit;render();document.querySelector('.roster-edit input')?.focus();});
 document.querySelectorAll('[data-roster-cancel]').forEach(b=>b.onclick=()=>{rosterEditing=null;render();});
 document.querySelectorAll('[data-roster-save]').forEach(b=>b.onclick=()=>saveRoster(b.closest('tr')));
 document.querySelectorAll('.roster-edit input').forEach(i=>i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();saveRoster(i.closest('tr'))}else if(e.key==='Escape'){rosterEditing=null;render()}});
 document.querySelectorAll('[data-set-person]').forEach(x=>x.onchange=()=>setStatus([x.dataset.setPerson],x.value));
 if($('bulkApply'))$('bulkApply').onclick=()=>{const chosen=picks.filter(x=>x.checked).map(x=>x.dataset.pick);if(!chosen.length){$('message').textContent='먼저 오른쪽 체크칸에서 사람을 선택해 주세요.';return;}if(twice($('bulkApply'),'한 번 더 누르면 '+chosen.length+'명 변경'))setStatus(chosen,$('bulkAction').value);};
 if($('publish'))$('publish').onclick=()=>{if(twice($('publish'),'한 번 더 누르면 공개'))save('publish',{confirm:true},'공개했습니다.')};
 if($('withdraw'))$('withdraw').onclick=()=>{if(twice($('withdraw'),'한 번 더 누르면 공개 취소'))save('withdraw',{confirm:true},'공개를 취소했습니다.')};
}
load();
})();
