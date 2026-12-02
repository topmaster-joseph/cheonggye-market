(()=>{'use strict';
// 2026 제3회 정기총회 — 기본계획 · 회의안건 · 경과보고 · 예산안 · 참가신청 (+ 임원: 참석관리, 공개관리)
const P=window.CGMA_PROGRAMS, $=id=>document.getElementById(id), E=x=>P.esc(x);
const won=x=>Number(x||0).toLocaleString('ko-KR')+'원';
const DAY='2026년 12월 17일(목)';
const GIFT='쓰레기봉투 50L 1묶음';
let s=null,active='',busy=false,authenticated=false;
// 예산안 탭 안의 세부 보기: 총회 행사 예산 · 2026년 결산 · 2027년 예산(결산·예산은 EKODI 상인회 회계에서 총무가 공개한 항목별 합계만).
const BUDGET_VIEWS=[['assembly','총회 예산'],['2026','2026년 결산'],['2027','2027년 예산']];
const ACCOUNTING_ADMIN='https://ekodi.kr/cgma/admin/accounting?tab=settings';
let budgetView='',summaries={};
const summaryUrl=y=>(location.hostname==='ekodi.kr'?'':'https://ekodi.kr')+'/storage/api/control/storage/google/cheonggye-accounting/public-summary?year='+encodeURIComponent(y);
async function loadSummary(y){
 if(summaries[y])return;summaries[y]={loading:true};
 try{const r=await fetch(summaryUrl(y),{cache:'no-store',credentials:'omit'});const j=await r.json();summaries[y]=r.ok&&j&&j.ok?j:{error:true};}
 catch{summaries[y]={error:true};}
 if(active==='예산안'&&budgetView===y)render();
}
const officer=()=>s?.role==='officer';
const chair=()=>officer()&&s.chair===true;
// 정회원·임원은 모든 탭, 그 밖의 방문자(비로그인·관계자)는 총회 개요·회의안건·참가신청만.
const memberView=()=>officer()||s?.role==='member';
let publicDone=null;
// Officers work on the draft; everyone else only ever sees the chair-approved publication.
const plan=()=>officer()?s.draft:s.published;

async function load(){
 $('content').textContent='';$('tabs').replaceChildren();
 try{
  await P.whenAuthReady();authenticated=Boolean(await P.currentUser());
  s=await P.rpc('cgma_assembly_2026_read',{},{auth:authenticated});
  if(!s||!['officer','member','guest','anonymous','unverified'].includes(s.role))throw Error('invalid_response');
  $('message').textContent='';render();
 }catch{
  $('message').textContent='총회 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  $('content').textContent='현재 총회 서비스 연결을 확인할 수 없습니다.';
 }
}
async function save(action,p,done){
 if(busy)return;busy=true;const old=s;document.querySelectorAll('#content button').forEach(b=>b.disabled=true);
 try{
  const next=await P.rpc('cgma_assembly_2026_write',{p_action:action,p:{...p,revision:old.revision,publishedRevision:old.published?.revision}},{auth:true});
  if(!next?.role)throw Error('invalid_response');s=next;render();$('message').textContent=done||'저장했습니다.';
 }catch{$('message').textContent='저장하지 못했습니다. 로그인 권한과 최신 상태를 확인한 뒤 다시 시도해 주세요.';}
 finally{busy=false;document.querySelectorAll('#content button').forEach(b=>b.disabled=false);}
}
const notPublished='<p class="notice">총회 계획을 회장 승인 후 공개합니다. 공개되면 이곳에서 확인할 수 있습니다.</p>';
const draftBadge=()=>officer()?'<p class="badge">'+(s.published?'임원 화면 · 공개본 '+E(s.published.revision)+' 기준 작업본':'임원 화면 · 아직 공개 전 작업본')+'</p>':'';
const venueText=d=>E(d.venue)+(d.venueConfirmed?'':' (예정)');

function basicPlan(){const d=plan();if(!d)return '<h2>기본계획</h2>'+notPublished;
 const rows=[['행사명',E(d.title)],['주제',E(d.theme||'함께 성장하는 상권, 함께 만들어가는 청계')],['일시',DAY+' 오후 3시~4시 (15:00~16:00, 60분)'],['장소',venueText(d)],['참석 대상',E(d.audience)],['예상 인원',E(d.count)+'명'],['참석 기념품','실제 참석자 1인 '+E(d.gift)],['식사',E(d.meal||'식사 제공 없음')],...(d.budgetTotal!=null?[['예산',won(d.budgetTotal)+' (예산안 탭 참고)']]:[]),['참가 신청','누구나 「참가신청」 탭에서 상호·이름으로 신청'],...(s.attendingCount!=null?[['현재 신청','참석 신청 '+Number(s.attendingCount)+'명']]:[])];
 let html='<h2>기본계획</h2>'+draftBadge()+'<dl class="plan">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
 if(officer())html+='<details class="edit"><summary>기본계획 수정</summary><form id="planForm"><div class="fields">'
  +'<label>장소<input name="venue" maxlength="100" required value="'+E(s.draft.venue)+'"></label>'
  +'<label>예상 인원<input name="count" type="number" min="1" max="500" required value="'+E(s.draft.count)+'"></label>'
  +'</div>'
  +'<label class="check"><input type="checkbox" name="venueConfirmed" '+(s.draft.venueConfirmed?'checked':'')+'> 장소 확정(체크하면 「예정」 표시가 사라집니다)</label>'
  +'<p class="hint">일시는 '+DAY+' 15:00~16:00로 확정되어 수정할 수 없습니다.</p><button class="primary">작업본 저장</button></form></details>';
 return html;
}
function agendaTab(){const d=plan();if(!d)return '<h2>회의안건</h2>'+notPublished;
 let html='<h2>회의안건</h2>'+draftBadge()+'<p class="hint">'+DAY+' 15:00~16:00 · 의결은 총회 당일 현장에서 진행합니다.</p><ol class="agenda">'
  +(d.agenda||[]).map(a=>typeof a==='string'?'<li><strong>'+E(a)+'</strong></li>':'<li><div class="agenda-head"><span class="time">'+E(a.time)+'</span><span class="kind kind-'+(a.kind==='심의·의결'?'vote':a.kind==='보고'?'report':'run')+'">'+E(a.kind)+'</span></div><strong>'+E(a.title)+'</strong>'+(a.detail?'<p>'+E(a.detail)+'</p>':'')+'</li>').join('')+'</ol>';
 if(officer())html+='<details class="edit"><summary>회의안건 수정</summary><form id="agendaForm"><p class="hint">한 줄에 한 안건: 시간 | 구분(진행·보고·심의·의결) | 안건명 | 설명</p><textarea name="agenda" rows="9" required>'
  +E((s.draft.agenda||[]).filter(a=>typeof a==='object').map(a=>[a.time,a.kind,a.title,a.detail].join(' | ')).join('\n'))+'</textarea><button class="primary">작업본 저장</button></form></details>';
 return html;
}
function progressTab(){const d=plan();if(!d)return '<h2>경과보고</h2>'+notPublished;
 const items=d.progress||[];
 let html='<h2>지난 1년간 경과보고</h2>'+draftBadge()+'<p class="hint">2025년 12월 ~ 2026년 11월 · 회의안건 3번 순서에서 보고합니다.</p>'
  +(items.length?'<ol class="progress">'+items.map(x=>{const todo=/확인필요/.test(x.detail||'');return '<li'+(todo?' class="todo"':'')+'><span class="period">'+E(x.period)+'</span><div><strong>'+E(x.title)+'</strong>'+(x.detail?'<p>'+E(x.detail)+'</p>':'')+'</div></li>';}).join('')+'</ol>':'<p>등록된 경과가 없습니다.</p>');
 if(officer())html+='<details class="edit"><summary>경과보고 수정</summary><form id="progressForm"><p class="hint">한 줄에 한 활동: 시기 | 활동명 | 내용</p><textarea name="progress" rows="10" required>'
  +E(items.map(x=>[x.period,x.title,x.detail].join(' | ')).join('\n'))+'</textarea><button class="primary">작업본 저장</button></form></details>';
 return html;
}
function budgetNav(){return '<nav class="subtabs" aria-label="예산안 보기">'+BUDGET_VIEWS.map(([k,l])=>'<button type="button" data-budget-view="'+k+'" aria-pressed="'+(budgetView===k)+'">'+l+'</button>').join('')+'</nav>';}
function yearTab(y){
 const label=y==='2026'?'2026년 결산':'2027년 예산', settled=y==='2026';
 const head='<h2>예산안</h2>'+budgetNav()+'<h3 class="subhead">'+label+'</h3>';
 const r=summaries[y];
 if(!r||r.loading){loadSummary(y);return head+'<p class="notice">상인회 회계 자료를 불러오는 중입니다.</p>';}
 if(r.error)return head+'<p class="notice">상인회 회계 자료를 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.</p>';
 if(!r.published)return head+'<p class="notice">'+(settled?'2026년 결산':'2027년 예산안')+'은 총무가 정리해 공개하면 이곳에 표시됩니다.</p>'+(officer()?'<p class="hint">임원 안내: <a href="'+E(ACCOUNTING_ADMIN)+'">상인회 수입·지출 관리 → 설정 → 총회 자료 공개</a>에서 '+y+'년을 체크하세요.'+(settled?'':' 2027년 장부가 없으면 먼저 ‘새 연도 시작’으로 만들어 주세요.')+'</p>':'');
 const asOf=r.checkedAt?new Date(r.checkedAt).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric'}):'';
 const table=(title,sec,inc)=>'<h4>'+title+'</h4><div class="table-wrap"><table class="settle"><thead><tr><th scope="col">항목</th>'+(settled?'<th scope="col">예산액</th><th scope="col">'+(inc?'수입액':'지출액')+'</th><th scope="col">차액</th>':'<th scope="col">산출 근거</th><th scope="col">예산액</th>')+'</tr></thead><tbody>'
  +sec.items.map(i=>'<tr><th scope="row">'+E(i.name)+'</th>'+(settled?'<td class="num">'+won(i.budget)+'</td><td class="num">'+won(i.actual)+'</td><td class="num">'+won(i.budget-i.actual)+'</td>':'<td>'+E(i.basis)+'</td><td class="num">'+won(i.budget)+'</td>')+'</tr>').join('')
  +'</tbody><tfoot><tr><th scope="row"'+(settled?'':' colspan="2"')+'>합계</th>'+(settled?'<td class="num">'+won(sec.budget)+'</td><td class="num"><strong>'+won(sec.actual)+'</strong></td><td class="num">'+won(sec.budget-sec.actual)+'</td>':'<td class="num"><strong>'+won(sec.budget)+'</strong></td>')+'</tr></tfoot></table></div>';
 return head+(settled?'<p class="hint">'+E(asOf)+' 기준 · 거래 '+Number(r.transactionCount||0).toLocaleString('ko-KR')+'건 반영 · 연말까지 집행분이 더해질 수 있습니다.</p>':'')
  +table('수입',r.income,true)+table('지출',r.expense,false)
  +(settled?'<p class="sum-line">잔액(차기 이월 예정) <strong>'+won(r.balance)+'</strong></p>':'<p class="sum-line">수입 '+won(r.income.budget)+' · 지출 '+won(r.expense.budget)+(r.income.budget===r.expense.budget?' · 수지 균형':' · 차이 '+won(r.income.budget-r.expense.budget))+'</p>')
  +'<p class="hint">항목별 합계만 공개합니다. 거래 세부내역은 정회원 화면(<a href="https://ekodi.kr/cgma/member/accounting">수입·지출</a>)에서 볼 수 있습니다.</p>';
}
function budgetTab(){const d=plan();
 if(!budgetView){const v=new URL(location.href).searchParams.get('view');budgetView=BUDGET_VIEWS.some(([k])=>k===v)?v:'assembly';}
 if(budgetView!=='assembly')return yearTab(budgetView);
 if(!d)return '<h2>예산안</h2>'+budgetNav()+notPublished;
 const lines=d.budgetLines||[];
 let html='<h2>예산안</h2>'+budgetNav()+'<h3 class="subhead">총회 예산</h3>'+draftBadge()+'<div class="table-wrap"><table class="budget"><thead><tr><th scope="col">항목</th><th scope="col">산출 근거</th><th scope="col">수량</th><th scope="col">단가</th><th scope="col">금액</th></tr></thead><tbody>'
  +lines.map(l=>'<tr><th scope="row">'+E(l.item)+'</th><td>'+E(l.basis)+'</td><td class="num">'+Number(l.qty).toLocaleString('ko-KR')+'</td><td class="num">'+won(l.unit)+'</td><td class="num">'+won(l.amount)+'</td><td class="calc">'+Number(l.qty).toLocaleString('ko-KR')+' × '+won(l.unit)+'</td></tr>').join('')
  +'</tbody><tfoot><tr><th scope="row" colspan="4">합계</th><td class="num"><strong>'+won(d.budgetTotal)+'</strong></td></tr></tfoot></table></div>'
  +'<ul class="budget-notes"><li>기념품(쓰레기봉투 50L 1묶음)은 실제 참석자에게만 전달하며, 미참석 인원분은 구매하지 않습니다.</li><li>1묶음 매수와 단가는 구매 시 확인합니다(확인필요).</li><li>식사는 제공하지 않습니다.</li><li>집행 내역은 상인회 회계 기준에 따라 정리합니다.</li></ul>';
 if(officer())html+='<details class="edit"><summary>예산안 수정</summary><form id="budgetForm"><p class="hint">한 줄에 한 항목: 항목 | 산출 근거 | 수량 | 단가(원). 금액과 합계는 자동 계산됩니다.</p><textarea name="lines" rows="7" required>'
  +E((s.draft.budgetLines||[]).map(l=>[l.item,l.basis,l.qty,l.unit].join(' | ')).join('\n'))+'</textarea><button class="primary">작업본 저장</button></form></details>';
 return html;
}
function publicSignup(p){
 const done=publicDone?'<p class="status">신청이 접수되었습니다: <strong>'+E(publicDone.no)+'번 · '+E(publicDone.store)+' · '+E(publicDone.name)+'</strong><br>임원 확인 후 확정됩니다. 변경·취소는 상인회 임원에게 문의해 주세요.</p>':'';
 return '<h2>참가신청</h2><p>'+DAY+' 15:00~16:00 · '+venueText(p)+'</p>'+done
  +'<form id="publicRsvp" class="rsvp"><label>상호<input name="store" maxlength="60" required autocomplete="organization" placeholder="예: 청계분식"></label><label>이름<input name="name" maxlength="30" required autocomplete="name" placeholder="예: 홍길동"></label><button class="primary">참석 신청</button></form>'
  +'<p class="hint">로그인 없이 누구나 신청할 수 있습니다. 상호·이름은 참석자 명단(신청순)에 표시됩니다. 실제 참석자에게 기념품(쓰레기봉투 50L 1묶음)을 드립니다.</p>'
  +(authenticated?'':'<p class="hint">상인회 정회원은 <a href="'+E(P.loginUrl())+'">로그인</a>하면 예산안·경과보고·참석자 명단까지 볼 수 있고, 신청 변경도 직접 할 수 있습니다.</p>');
}
function roster(){
 const list=s.roster||[];
 return '<h2>참석자 명단</h2><p class="hint">참석 신청 순서대로 표시합니다 · 총 '+list.length+'명</p>'
  +(list.length?'<div class="table-wrap"><table class="settle roster"><thead><tr><th scope="col">연번</th><th scope="col">상호</th><th scope="col">이름</th>'+(officer()?'<th scope="col">상태</th>':'')+'</tr></thead><tbody>'
  +list.map(x=>'<tr><td class="num">'+E(x.no)+'</td><td>'+(x.store?E(x.store):'<span class="muted">미입력</span>')+'</td><td>'+E(x.name)+'</td>'+(officer()?'<td>'+(x.paid?'기념품 전달':x.present?'출석':x.approved?'확정':'확인 대기')+(x.role==='public'?' · 비로그인 신청':'')+'</td>':'')+'</tr>').join('')
  +'</tbody></table></div>':'<p class="notice">아직 참석 신청이 없습니다.</p>');
}
function signup(){const p=s.published;
 if(!p)return '<h2>참가신청</h2>'+notPublished;
 if(!authenticated||s.role==='unverified'||s.role==='anonymous')return publicSignup(p);
 const record=officer()?s.ownAttendance:s.attendance;const a=record&&record.revision===p.revision?record:null;
 const status=a?(a.choice==='참석'?(a.approved?'참석 신청 완료':'참석 신청 접수 · 임원 확인 대기'):'불참으로 응답'):'아직 신청하지 않았습니다';
 return '<h2>참가신청</h2><p>'+DAY+' 15:00~16:00 · '+venueText(p)+'</p><p class="status">내 신청 상태: <strong>'+E(status)+'</strong>'+(a?.present?' · 출석 확인':'')+(a?.paid?' · 기념품 전달 완료':'')+'</p>'
  +(s.role==='guest'?'<p class="hint">상권 관계자 신청은 임원 확인 후 확정됩니다.</p>':'')
  +(a?.present?'':'<form id="rsvp" class="rsvp"><label>상호<input name="store" maxlength="60" autocomplete="organization" value="'+E(a?.store||'')+'" placeholder="참석 시 필수"></label><label>이름<input name="name" maxlength="30" autocomplete="name" value="'+E(a?.name||'')+'" placeholder="참석 시 필수"></label><label class="choice"><input type="radio" name="choice" value="참석" required '+(a?.choice==='참석'?'checked':'')+'> 참석합니다</label><label class="choice"><input type="radio" name="choice" value="불참" '+(a?.choice==='불참'?'checked':'')+'> 참석하기 어렵습니다</label><button class="primary">'+(a?'신청 변경':'신청하기')+'</button></form>')
  +'<p class="hint">신청은 총회 전까지 변경할 수 있습니다. 실제 참석자에게 기념품(쓰레기봉투 50L 1묶음)을 드립니다.</p>';
}
function attendance(){const rev=s.published?.revision;if(rev==null)return '<h2>참석관리</h2><p>공개 후 참가 신청이 시작됩니다.</p>';
 const current=Object.entries(s.attendance||{}).filter(([,a])=>a.revision===rev);const yes=current.filter(([,a])=>a.choice==='참석');
 const present=yes.filter(([,a])=>a.present).length,paid=yes.filter(([,a])=>a.paid).length;
 return '<h2>참석관리</h2><div class="counts"><span>참석 신청<b>'+yes.length+'</b></span><span>불참<b>'+(current.length-yes.length)+'</b></span><span>출석<b>'+present+'</b></span><span>기념품<b>'+paid+'</b></span></div>'
  +(yes.length?yes.map(([person,a])=>{const r=(s.roster||[]).find(x=>x.person===person)||{};return [r.no||999,person,a,r];}).sort((x,y)=>x[0]-y[0]).map(([no,person,a,r])=>'<details class="row"><summary><span>'+(r.no?E(r.no)+'. ':'')+(r.store?E(r.store)+' · ':'')+E(r.name||person.slice(0,8))+' <small>('+(a.role==='guest'?'상권 관계자':a.role==='public'?'비로그인 신청':a.role==='officer'?'임원':'정회원')+')</small></span><small>'+(a.paid?'기념품 전달':a.present?'출석':a.approved?'신청 확정':'확인 대기')+'</small></summary><div class="actions">'
   +(!a.approved?'<button data-action="approve_guest" data-person="'+E(person)+'">관계자 참석 확인</button>':'')
   +(a.approved&&!a.present?'<button data-action="checkin" data-person="'+E(person)+'">출석 확인(당일)</button>':'')
   +(a.present&&!a.paid?'<button data-action="gift_record" data-gift="'+GIFT+'" data-person="'+E(person)+'">기념품 전달 기록</button>':'')
   +'</div></details>').join(''):'<p>아직 참석 신청이 없습니다.</p>')
  +'<p class="hint">전달 기록은 구매 기능이 아닙니다. 출석 확인은 총회 당일부터 가능합니다.</p>';
}
function publishTab(){const p=s.published;
 return '<h2>공개관리</h2><p>공개와 공개 취소는 <strong>회장(최고관리자) 승인</strong>으로 진행합니다. 다른 임원의 추가 승인은 필요하지 않습니다.</p>'
  +'<p class="status">현재 상태: <strong>'+(p?'공개 중 (공개본 '+E(p.revision)+')':'공개 전')+'</strong></p>'
  +(chair()?'<div class="actions"><button class="primary" id="publish">'+(p?'작업본으로 공개본 갱신':'회장 승인 · 회원에게 공개')+'</button>'+(p?'<button id="withdraw">공개 취소</button>':'')+'</div><p class="hint">공개하면 기본계획·회의안건·경과보고·예산안이 회원에게 보이고 참가신청이 열립니다. 기존 참가 신청은 유지됩니다. 회원 알림은 자동 발송하지 않습니다.</p>'
   :'<p class="hint">회장 계정으로 로그인하면 공개 승인 버튼이 표시됩니다.</p>');
}
function parseRows(text,cols){return String(text).split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{const v=l.split('|').map(x=>x.trim());while(v.length<cols)v.push('');return v;});}
function draftPayload(extra){const d=s.draft;return {date:'2026-12-17',start:'15:00',end:'16:00',venue:d.venue,venueConfirmed:Boolean(d.venueConfirmed),gift:GIFT,count:Number(d.count),progress:(d.progress||[]).map(x=>({period:x.period,title:x.title,detail:x.detail})),agenda:(d.agenda||[]).filter(a=>typeof a==='object'),budgetLines:(d.budgetLines||[]).map(l=>({item:l.item,basis:l.basis,qty:String(l.qty),unit:String(l.unit)})),...extra};}

function render(){
 $('account').replaceChildren();const status=document.createElement('small');
 status.textContent=chair()?'회장(최고관리자)':officer()?'임원':s.role==='member'?'정회원':s.role==='guest'?'상권 관계자':s.role==='unverified'?'통합 신원 확인 필요':'로그인 전';$('account').append(status);
 if(!authenticated){const a=document.createElement('a');a.className='action';a.href=P.loginUrl();a.textContent='에코디 통합 로그인';$('account').append(a);}
 else{const b=document.createElement('button');b.textContent='로그아웃';b.onclick=async()=>{try{await P.signOut();location.reload()}catch{$('message').textContent='로그아웃 실패'}};$('account').append(b);}
 const sections=memberView()?{'기본계획':basicPlan,'회의안건':agendaTab,'경과보고':progressTab,'예산안':budgetTab,'참가신청':signup,'참석자명단':roster,...(officer()?{'참석관리':attendance,'공개관리':publishTab}:{})}
  :{'기본계획':basicPlan,'회의안건':agendaTab,'참가신청':signup};
 if(!sections[active]){const requested=new URL(location.href).searchParams.get('tab');active=sections[requested]?requested:'기본계획';}
 $('tabs').replaceChildren();$('tabs').dataset.count=String(Object.keys(sections).length);
 for(const name of Object.keys(sections)){const b=document.createElement('button');b.textContent=name;b.setAttribute('aria-pressed',String(active===name));b.onclick=()=>{active=name;const u=new URL(location.href);u.searchParams.set('tab',name);history.replaceState(history.state,'',u);$('message').textContent='';render()};$('tabs').append(b);}
 $('content').innerHTML=sections[active]();
 const bind=(id,fn)=>{const f=$(id);if(f)f.onsubmit=e=>{e.preventDefault();fn(Object.fromEntries(new FormData(f)));}};
 bind('planForm',v=>save('draft',draftPayload({venue:v.venue,count:Number(v.count),venueConfirmed:v.venueConfirmed==='on'})));
 bind('progressForm',v=>save('draft',draftPayload({progress:parseRows(v.progress,3).map(([period,title,detail])=>({period,title,detail}))})));
 bind('agendaForm',v=>save('draft',draftPayload({agenda:parseRows(v.agenda,4).map(([time,kind,title,detail])=>({time,kind:['진행','보고','심의·의결'].includes(kind)?kind:'진행',title,detail}))})));
 bind('budgetForm',v=>save('draft',draftPayload({budgetLines:parseRows(v.lines,4).map(([item,basis,qty,unit])=>({item,basis,qty:qty.replace(/[^0-9]/g,'')||'0',unit:unit.replace(/[^0-9]/g,'')||'0'}))})));
 bind('rsvp',v=>{if(v.choice==='참석'&&(!String(v.store||'').trim()||!String(v.name||'').trim())){$('message').textContent='참석 신청은 상호와 이름을 입력해 주세요.';return;}save('rsvp',v,'참가 신청을 저장했습니다.');});
 bind('publicRsvp',async v=>{if(busy)return;busy=true;document.querySelectorAll('#content button').forEach(b=>b.disabled=true);
  try{const r=await P.rpc('cgma_assembly_2026_public_rsvp',{p:{store:String(v.store).trim(),name:String(v.name).trim()}},{auth:false});if(!r?.ok)throw Error('invalid_response');publicDone=r;s.attendingCount=Number(s.attendingCount||0)+1;$('message').textContent='참석 신청이 접수되었습니다.';render();}
  catch(e){const m=String(e?.message||'');$('message').textContent=m.includes('already_registered')?'같은 상호·이름으로 이미 신청되어 있습니다.':m.includes('rsvp_busy')?'신청이 몰리고 있습니다. 잠시 후 다시 시도해 주세요.':m.includes('rsvp_closed')?'참가 신청이 마감되었습니다.':'신청하지 못했습니다. 상호와 이름을 확인한 뒤 다시 시도해 주세요.';}
  finally{busy=false;document.querySelectorAll('#content button').forEach(b=>b.disabled=false);}});
 document.querySelectorAll('[data-budget-view]').forEach(b=>b.onclick=()=>{budgetView=b.dataset.budgetView;const u=new URL(location.href);u.searchParams.set('view',budgetView);history.replaceState(history.state,'',u);render();});
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{if(confirm('이 기록을 저장하시겠습니까?'))save(b.dataset.action,{person:b.dataset.person,gift:b.dataset.gift})});
 if($('publish'))$('publish').onclick=()=>{if(confirm('회장 승인으로 총회 계획을 회원에게 공개하시겠습니까?'))save('publish',{confirm:true},'공개했습니다.')};
 if($('withdraw'))$('withdraw').onclick=()=>{if(confirm('공개를 취소하시겠습니까? 회원 화면에서 계획이 숨겨집니다.'))save('withdraw',{confirm:true},'공개를 취소했습니다.')};
}
load();
})();
