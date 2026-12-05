(()=>{'use strict';
// 2026 제3회 정기총회 — 기본계획 · 회의안건 · 경과보고 · 예산안 · 참가신청 (+ 임원: 참석관리, 공개관리)
const P=window.CGMA_PROGRAMS, $=id=>document.getElementById(id), E=x=>P.esc(x);
const won=x=>Number(x||0).toLocaleString('ko-KR')+'원';
const DAY='2026년 12월 17일(목)';
const GIFT='쓰레기봉투 50L 1묶음';
let s=null,active='',busy=false,authenticated=false;
// 예산안 탭 안의 세부 보기: 총회 행사 예산 · 2026년 결산 · 2027년 예산(결산·예산은 EKODI 상인회 회계에서 총무가 공개한 항목별 합계만).
// '2026b' = 2026년 예산(예산만), '2026' = 2026년 결산, '2027' = 2027년 예산. 총무가 상인회 수입·지출 설정에서 각각 공개한다.
const BUDGET_VIEWS=[['assembly','총회 예산'],['2026b','2026년 예산'],['2026','2026년 결산'],['2027','2027년 예산']];
const ACCOUNTING_ADMIN='https://ekodi.kr/cgma/admin/accounting?tab=settings';
let budgetView='',summaries={};
const summaryUrl=v=>(location.hostname==='ekodi.kr'?'':'https://ekodi.kr')+'/storage/api/control/storage/google/cheonggye-accounting/public-summary?year='+encodeURIComponent(v.slice(0,4))+(v.endsWith('b')?'&mode=budget':'');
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
// 화면 그대로 수정: 임원이 「화면에서 수정」을 누르면 보이는 목록·표가 그 자리에서 편집 칸이 된다(글상자 형식 없음).
let editMode='';
const EDITABLE=new Set(['기본계획','회의안건','경과보고','예산안']);
const ce=(f,v,cls,ph)=>'<span class="ce '+(cls||'')+'" contenteditable="true" role="textbox" data-f="'+f+'" data-ph="'+E(ph||'')+'">'+E(v??'')+'</span>';
const editBar=()=>officer()?(editMode===active?'<div class="savebar" role="region" aria-label="수정 저장"><span>화면에서 수정 중 · 작업본(공개본은 회장 승인 후 반영)</span><button type="button" id="editCancel">취소</button><button type="button" class="primary" id="editSave">작업본 저장</button></div>':'<p class="edit-toggle"><button type="button" id="editStart">✎ 화면에서 수정</button></p>'):'';
const rowTools=()=>'<span class="row-tools"><button type="button" data-move="-1" aria-label="위로">↑</button><button type="button" data-move="1" aria-label="아래로">↓</button><button type="button" class="danger" data-remove aria-label="삭제">삭제</button></span>';
const editing=()=>officer()&&editMode===active;
// Officers work on the draft; everyone else only ever sees the chair-approved publication.
const plan=()=>officer()?s.draft:s.published;

// 당일 진행(라이브): 총회 당일에는 누구나 첫 화면에서 생중계와 진행 순서를 본다.
// 진행 순서는 공개된 회의안건 시간대로 자동 표시하고, 임원이 「지금 순서」를 직접 넘기면 그 값을 따른다.
// 생중계 주소·상태·안내는 임원이 회장 승인 없이 바로 바꾼다(당일 실시간 운영).
const LIVE_TAB='당일 진행';
let liveTimer=null;
const nowKst=()=>{const q=new URL(location.href).searchParams.get('now');const m=q&&/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(q);
 if(m)return {date:m[1],min:+m[2]*60+ +m[3]};const n=new Date(Date.now()+9*36e5);return {date:n.toISOString().slice(0,10),min:n.getUTCHours()*60+n.getUTCMinutes()};};
const toMin=t=>{const m=/(\d{1,2}):(\d{2})/.exec(String(t||''));return m?+m[1]*60+ +m[2]:null;};
const span=t=>{const x=String(t||'').split(/[~\-–]/);return [toMin(x[0]),toMin(x[1])];};
const liveState=()=>(s&&s.live&&typeof s.live==='object')?s.live:{};
const pubAgenda=()=>((s?.published?.agenda)||[]).filter(a=>a&&typeof a==='object');
function phase(){const p=s?.published;if(!p)return 'none';const n=nowKst(),st=liveState().status;
 if(st==='live')return 'live';if(st==='ended')return 'ended';
 if(n.date<p.date)return 'upcoming';if(n.date>p.date)return 'ended';
 if(st==='before')return 'today';const a=toMin(p.start),b=toMin(p.end);
 return n.min<a?'today':n.min<b+30?'live':'ended';}
function currentIndex(){const c=liveState().current;const list=pubAgenda();
 if(Number.isInteger(c)&&c>=0&&c<list.length)return c;
 const ph=phase();if(ph==='ended')return list.length;if(ph!=='live')return -1;
 const n=nowKst().min;let idx=-1;list.forEach((a,i)=>{const [x,y]=span(a.time);if(x!=null&&n>=x&&(y==null||n<y))idx=i;});
 if(idx<0){const first=span(list[0]?.time)[0];if(first!=null&&n<first)return -1;const last=span(list[list.length-1]?.time)[1];if(last!=null&&n>=last)return list.length;}
 return idx;}
const showLiveTab=()=>{const p=s?.published;if(officer())return true;if(!p)return false;const n=nowKst();
 return n.date===p.date||liveState().status==='live'||(n.date>p.date&&Boolean(liveState().streamUrl));};
const isEventDay=()=>{const p=s?.published;return Boolean(p)&&(nowKst().date===p.date||liveState().status==='live');};
function embedUrl(u){let x;try{x=new URL(u)}catch{return null}if(x.protocol!=='https:')return null;const h=x.hostname.replace(/^www\.|^m\./,'');let id='';
 if(h==='youtu.be')id=x.pathname.slice(1).split('/')[0];
 else if(h==='youtube.com'||h==='youtube-nocookie.com'){const seg=x.pathname.split('/').filter(Boolean);
  if(seg[0]==='watch')id=x.searchParams.get('v')||'';else if(['live','embed','shorts'].includes(seg[0]))id=seg[1]||'';
  else if(seg[0]==='channel'&&seg[2]==='live'&&/^[\w-]{10,40}$/.test(seg[1]))return 'https://www.youtube.com/embed/live_stream?channel='+seg[1]+'&autoplay=1&mute=1&playsinline=1';}
 return /^[\w-]{6,20}$/.test(id)?'https://www.youtube.com/embed/'+id+'?autoplay=1&mute=1&playsinline=1&rel=0':null;}
function liveTab(){const p=s.published;
 if(!p)return '<h2>'+LIVE_TAB+'</h2>'+notPublished+(officer()?liveControls():'');
 const l=liveState(),ph=phase(),cur=currentIndex(),list=pubAgenda();
 const badge={live:'<span class="live-dot" aria-hidden="true"></span>지금 진행 중',today:'오늘 '+E(p.start)+' 시작',upcoming:E(DAY)+' '+E(p.start)+' 시작 예정',ended:'총회를 마쳤습니다'}[ph]||'';
 const url=String(l.streamUrl||''),emb=url?embedUrl(url):null;
 const video=emb?'<div class="live-video"><iframe src="'+E(emb)+'" title="정기총회 생중계" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>'
  :url?'<p class="live-link"><a class="action" href="'+E(url)+'" target="_blank" rel="noopener">'+(ph==='ended'?'다시보기':'생중계 보기')+' ↗</a></p>'
  :'<div class="live-video empty"><p>'+(ph==='ended'?'총회를 마쳤습니다. 다시보기 영상이 준비되면 이곳에 표시합니다.':'생중계 화면은 총회 시작 전에 이곳에 열립니다.')+'</p></div>';
 const now=cur>=0&&cur<list.length?list[cur]:null;
 let html='<section class="live-hero phase-'+ph+'" aria-live="polite"><p class="live-badge">'+badge+'</p><h2>'+E(p.title||'제3회 청계면상인회 정기총회')+'</h2>'
  +'<p class="live-meta">'+DAY+' '+E(p.start)+'~'+E(p.end)+(p.venue?' · '+venueText(p):'')+'</p>'
  +(l.notice?'<p class="live-notice">'+E(l.notice)+'</p>':'')+video
  +(now?'<p class="live-now"><small>지금 순서</small><strong>'+E(now.title)+'</strong>'+(now.time?'<span>'+E(now.time)+'</span>':'')+'</p>':'')+'</section>'
  +'<h3 class="subhead">진행 순서</h3><ol class="agenda live-order">'
  +list.map((a,i)=>{const stt=i<cur?'done':i===cur?'now':'next';return '<li class="'+stt+'"'+(stt==='now'?' aria-current="step"':'')+'><div class="agenda-head"><span class="time">'+E(a.time)+'</span><span class="kind kind-'+(a.kind==='심의·의결'?'vote':a.kind==='보고'?'report':'run')+'">'+E(a.kind)+'</span>'+(stt==='now'?'<span class="now-tag">지금</span>':stt==='done'?'<span class="done-tag">완료</span>':'')+'</div><strong>'+E(a.title)+'</strong>'+(a.detail?'<p>'+E(a.detail)+'</p>':'')+'</li>';}).join('')
  +'</ol><p class="hint">진행 순서는 시간에 맞춰 자동으로 표시되며, 현장 진행에 따라 바뀔 수 있습니다. 화면은 30초마다 새로 고칩니다.</p>';
 return html+(officer()?liveControls():'');}
function liveControls(){const l=liveState(),list=pubAgenda(),c=Number.isInteger(l.current)?l.current:null,st=l.status||'auto';
 const sb=(v,t)=>'<button type="button" data-live-status="'+v+'" aria-pressed="'+(st===v)+'">'+t+'</button>';
 return '<section class="live-controls" aria-label="임원 당일 진행"><h3>임원 · 당일 진행 관리 <small>저장 즉시 모두에게 반영</small></h3>'
  +'<form id="liveUrlForm" class="live-row"><label>생중계 주소<input name="streamUrl" type="url" inputmode="url" placeholder="https://www.youtube.com/live/…" value="'+E(l.streamUrl||'')+'"></label><button type="submit">주소 저장</button></form>'
  +'<p class="hint">유튜브 라이브 주소(youtube.com/live/…, youtu.be/…)는 이 화면 안에서 바로 재생됩니다. 그 밖의 주소는 「생중계 보기」 버튼으로 연결합니다.</p>'
  +'<div class="live-row"><span>진행 상태</span>'+sb('auto','자동(시간 기준)')+sb('before','시작 전')+sb('live','진행 중')+sb('ended','종료')+'</div>'
  +'<div class="live-row"><span>지금 순서</span><button type="button" data-live-step="-1"'+(list.length?'':' disabled')+'>◀ 이전</button><strong class="live-cur">'+(c==null?'시간 기준 자동':E((c+1)+'. '+(list[c]?.title||'')))+'</strong><button type="button" data-live-step="1"'+(list.length?'':' disabled')+'>다음 ▶</button><button type="button" data-live-auto'+(c==null?' disabled':'')+'>자동으로</button></div>'
  +'<form id="liveNoticeForm" class="live-row"><label>안내 한 줄<input name="notice" maxlength="200" placeholder="예: 잠시 후 개회합니다" value="'+E(l.notice||'')+'"></label><button type="submit">안내 저장</button></form></section>';}
async function liveSave(patch,done){if(busy)return;busy=true;document.querySelectorAll('.live-controls button').forEach(b=>b.disabled=true);
 try{const next=await P.rpc('cgma_assembly_2026_live_set',{p:patch},{auth:true});if(!next?.role)throw Error('invalid_response');s=next;render();$('message').textContent=done||'반영했습니다.';}
 catch(e){const m=String(e?.message||'');$('message').textContent=m.includes('invalid_stream_url')?'생중계 주소는 https:// 로 시작하는 전체 주소를 넣어 주세요.':m.includes('invalid_notice')?'안내 문구는 200자 이내로, < > 기호 없이 입력해 주세요.':'반영하지 못했습니다. 임원 로그인 상태를 확인한 뒤 다시 시도해 주세요.';render();}
 finally{busy=false;document.querySelectorAll('.live-controls button').forEach(b=>b.disabled=false);}}
function bindLive(){
 const uf=$('liveUrlForm');if(uf)uf.onsubmit=e=>{e.preventDefault();liveSave({streamUrl:String(new FormData(uf).get('streamUrl')||'').trim()},'생중계 주소를 반영했습니다.');};
 const nf=$('liveNoticeForm');if(nf)nf.onsubmit=e=>{e.preventDefault();liveSave({notice:String(new FormData(nf).get('notice')||'').trim()},'안내를 반영했습니다.');};
 document.querySelectorAll('[data-live-status]').forEach(b=>b.onclick=()=>liveSave({status:b.dataset.liveStatus},'진행 상태를 반영했습니다.'));
 document.querySelectorAll('[data-live-step]').forEach(b=>b.onclick=()=>{const n=pubAgenda().length;if(!n)return;const base=Number.isInteger(liveState().current)?liveState().current:Math.max(-1,Math.min(currentIndex(),n-1));
  liveSave({current:Math.max(0,Math.min(n-1,base+Number(b.dataset.liveStep)))},'지금 순서를 바꿨습니다.');});
 const au=document.querySelector('[data-live-auto]');if(au)au.onclick=()=>liveSave({current:null},'시간 기준 자동 표시로 바꿨습니다.');
 clearInterval(liveTimer);liveTimer=null;
 if(active===LIVE_TAB)liveTimer=setInterval(async()=>{
  if(document.hidden||busy||document.activeElement?.closest?.('.live-controls'))return;
  try{const next=await P.rpc('cgma_assembly_2026_read',{},{auth:authenticated});if(next?.role){s=next;if(active===LIVE_TAB)render();}}catch{/* 다음 주기에 다시 시도 */}
 },30000);
}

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
 if(editing()){const x=s.draft;return '<h2>기본계획</h2>'+draftBadge()+'<dl class="plan editing">'
   +'<div><dt>일시</dt><dd>'+DAY+' 15:00~16:00 <small class="muted">(확정 · 수정 불가)</small></dd></div>'
   +'<div><dt>장소</dt><dd>'+ce('venue',x.venue,'wide','장소')+' <label class="inline-check"><input type="checkbox" data-f="venueConfirmed"'+(x.venueConfirmed?' checked':'')+'> 확정</label></dd></div>'
   +'<div><dt>예상 인원</dt><dd><input class="inline-num" type="number" min="1" max="500" data-f="count" value="'+E(x.count)+'">명</dd></div>'
   +'<div><dt>참석 기념품</dt><dd>실제 참석자 1인 '+E(x.gift)+' <small class="muted">(확정)</small></dd></div></dl>'+editBar();}
 const rows=[['행사명',E(d.title)],['주제',E(d.theme||'함께 성장하는 상권, 함께 만들어가는 청계')],['일시',DAY+' 오후 3시~4시 (15:00~16:00, 60분)'],['장소',venueText(d)],['참석 대상',E(d.audience)],['예상 인원',E(d.count)+'명'],['참석 기념품','실제 참석자 1인 '+E(d.gift)],['식사',E(d.meal||'식사 제공 없음')],...(d.budgetTotal!=null?[['예산',won(d.budgetTotal)+' (예산안 탭 참고)']]:[]),['참가 신청','누구나 「참가신청」 탭에서 상호·이름으로 신청'],...(s.attendingCount!=null?[['현재 신청','참석 신청 '+Number(s.attendingCount)+'명']]:[])];
 return '<h2>기본계획</h2>'+draftBadge()+'<dl class="plan">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+editBar();
}
function agendaTab(){const d=plan();if(!d)return '<h2>회의안건</h2>'+notPublished;
 if(editing()){const kinds=['진행','보고','심의·의결'];return '<h2>회의안건</h2>'+draftBadge()+'<ol class="agenda editing" data-list="agenda">'
   +(s.draft.agenda||[]).filter(a=>typeof a==='object').map(a=>'<li data-row><div class="agenda-head">'+ce('time',a.time,'time','시간')+'<select data-f="kind" aria-label="구분">'+kinds.map(k=>'<option'+(k===a.kind?' selected':'')+'>'+k+'</option>').join('')+'</select>'+rowTools()+'</div>'+ce('title',a.title,'title','안건명')+ce('detail',a.detail,'detail','설명(선택)')+'</li>').join('')
   +'</ol><p><button type="button" data-add="agenda">+ 안건 추가</button></p>'+editBar();}
 let html='<h2>회의안건</h2>'+draftBadge()+'<p class="hint">'+DAY+' 15:00~16:00 · 의결은 총회 당일 현장에서 진행합니다.</p><ol class="agenda">'
  +(d.agenda||[]).map(a=>typeof a==='string'?'<li><strong>'+E(a)+'</strong></li>':'<li><div class="agenda-head"><span class="time">'+E(a.time)+'</span><span class="kind kind-'+(a.kind==='심의·의결'?'vote':a.kind==='보고'?'report':'run')+'">'+E(a.kind)+'</span></div><strong>'+E(a.title)+'</strong>'+(a.detail?'<p>'+E(a.detail)+'</p>':'')+'</li>').join('')+'</ol>';
 return html+editBar();
}
function progressTab(){const d=plan();if(!d)return '<h2>경과보고</h2>'+notPublished;
 const items=d.progress||[];
 if(editing())return '<h2>지난 1년간 경과보고</h2>'+draftBadge()+'<ol class="progress editing" data-list="progress">'
   +(s.draft.progress||[]).map(x=>'<li data-row>'+ce('period',x.period,'period','시기')+'<div>'+ce('title',x.title,'title','활동명')+ce('detail',x.detail,'detail','내용(선택)')+'</div>'+rowTools()+'</li>').join('')
   +'</ol><p><button type="button" data-add="progress">+ 활동 추가</button></p>'+editBar();
 let html='<h2>지난 1년간 경과보고</h2>'+draftBadge()+'<p class="hint">2025년 12월 ~ 2026년 11월 · 회의안건 3번 순서에서 보고합니다.</p>'
  +(items.length?'<ol class="progress">'+items.map(x=>{const todo=/확인필요/.test(x.detail||'');return '<li'+(todo?' class="todo"':'')+'><span class="period">'+E(x.period)+'</span><div><strong>'+E(x.title)+'</strong>'+(x.detail?'<p>'+E(x.detail)+'</p>':'')+'</div></li>';}).join('')+'</ol>':'<p>등록된 경과가 없습니다.</p>');
 return html+editBar();
}
function budgetEditRow(l){return '<tr data-row><th scope="row">'+ce('item',l.item,'','항목')+'</th><td>'+ce('basis',l.basis,'','산출 근거')+'</td><td class="num"><input class="inline-num" type="number" min="0" max="99999" data-f="qty" value="'+E(l.qty)+'" aria-label="수량"></td><td class="num"><input class="inline-num wide" type="number" min="0" max="99999999" data-f="unit" value="'+E(l.unit)+'" aria-label="단가"></td><td class="num" data-amount>'+won(Number(l.qty)*Number(l.unit))+'</td><td>'+rowTools()+'</td></tr>';}
function budgetNav(){return '<nav class="subtabs" aria-label="예산안 보기">'+BUDGET_VIEWS.map(([k,l])=>'<button type="button" data-budget-view="'+k+'" aria-pressed="'+(budgetView===k)+'">'+l+'</button>').join('')+'</nav>';}
function yearTab(y){
 const label=(BUDGET_VIEWS.find(([k])=>k===y)||[0,''])[1], settled=y==='2026';
 const head='<h2>예산안</h2>'+budgetNav()+'<h3 class="subhead">'+label+'</h3>';
 const r=summaries[y];
 if(!r||r.loading){loadSummary(y);return head+'<p class="notice">상인회 회계 자료를 불러오는 중입니다.</p>';}
 if(r.error)return head+'<p class="notice">상인회 회계 자료를 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.</p>';
 if(!r.published)return head+'<p class="notice">'+E(label)+'은 총무가 정리해 공개하면 이곳에 표시됩니다.</p>'+(officer()?'<p class="hint">임원 안내: <a href="'+E(ACCOUNTING_ADMIN)+'">상인회 수입·지출 관리 → 설정 → 총회 자료 공개</a>에서 '+y+'년을 체크하세요.'+(settled?'':' 2027년 장부가 없으면 먼저 ‘새 연도 시작’으로 만들어 주세요.')+'</p>':'');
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
 if(editing())return '<h2>예산안</h2>'+budgetNav()+'<h3 class="subhead">총회 예산</h3>'+draftBadge()+'<div class="table-wrap"><table class="budget editing" data-list="budget"><thead><tr><th scope="col">항목</th><th scope="col">산출 근거</th><th scope="col">수량</th><th scope="col">단가(원)</th><th scope="col">금액</th><th scope="col"><span class="sr">관리</span></th></tr></thead><tbody>'
   +(s.draft.budgetLines||[]).map(budgetEditRow).join('')+'</tbody><tfoot><tr><th scope="row" colspan="4">합계</th><td class="num"><strong data-total>'+won(s.draft.budgetTotal)+'</strong></td><td></td></tr></tfoot></table></div>'
   +'<p><button type="button" data-add="budget">+ 항목 추가</button></p><p class="hint">금액과 합계는 수량×단가로 자동 계산됩니다.</p>'+editBar();
 const lines=d.budgetLines||[];
 let html='<h2>예산안</h2>'+budgetNav()+'<h3 class="subhead">총회 예산</h3>'+draftBadge()+'<div class="table-wrap"><table class="budget"><thead><tr><th scope="col">항목</th><th scope="col">산출 근거</th><th scope="col">수량</th><th scope="col">단가</th><th scope="col">금액</th></tr></thead><tbody>'
  +lines.map(l=>'<tr><th scope="row">'+E(l.item)+'</th><td>'+E(l.basis)+'</td><td class="num">'+Number(l.qty).toLocaleString('ko-KR')+'</td><td class="num">'+won(l.unit)+'</td><td class="num">'+won(l.amount)+'</td><td class="calc">'+Number(l.qty).toLocaleString('ko-KR')+' × '+won(l.unit)+'</td></tr>').join('')
  +'</tbody><tfoot><tr><th scope="row" colspan="4">합계</th><td class="num"><strong>'+won(d.budgetTotal)+'</strong></td></tr></tfoot></table></div>'
  +'<ul class="budget-notes"><li>기념품(쓰레기봉투 50L 1묶음)은 실제 참석자에게만 전달하며, 미참석 인원분은 구매하지 않습니다.</li><li>1묶음 매수와 단가는 구매 시 확인합니다(확인필요).</li><li>식사는 제공하지 않습니다.</li><li>집행 내역은 상인회 회계 기준에 따라 정리합니다.</li></ul>';
 return html+editBar();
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
 if(active==='회의안건')return {agenda:rows('agenda').map(r=>({time:txt(r,'time'),kind:val(r,'kind')||'진행',title:txt(r,'title'),detail:txt(r,'detail')})).filter(a=>a.title)};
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
  const html=b.dataset.add==='budget'?budgetEditRow({item:'',basis:'',qty:1,unit:0}):b.dataset.add==='agenda'?'<li data-row><div class="agenda-head">'+ce('time','','time','시간')+'<select data-f="kind" aria-label="구분"><option>진행</option><option>보고</option><option>심의·의결</option></select>'+rowTools()+'</div>'+ce('title','','title','안건명')+ce('detail','','detail','설명(선택)')+'</li>':'<li data-row>'+ce('period','','period','시기')+'<div>'+ce('title','','title','활동명')+ce('detail','','detail','내용(선택)')+'</div>'+rowTools()+'</li>';
  (list.tBodies?.[0]||list).insertAdjacentHTML('beforeend',html);bindInlineEdit();const last=[...list.querySelectorAll('[data-row]')].pop();last?.querySelector('[contenteditable]')?.focus();});
 content.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{const row=b.closest('[data-row]');const dir=Number(b.dataset.move);const sib=dir<0?row.previousElementSibling:row.nextElementSibling;if(sib)dir<0?sib.before(row):sib.after(row);});
 content.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{if(twice(b,'한 번 더 누르면 삭제')){b.closest('[data-row]').remove();recalcBudget();}});
 content.querySelectorAll('[data-list="budget"] input').forEach(i=>i.oninput=recalcBudget);
 content.querySelectorAll('[contenteditable]').forEach(el=>el.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!el.classList.contains('detail')){e.preventDefault();}});
}
function render(){
 $('account').replaceChildren();const status=document.createElement('small');
 status.textContent=chair()?'회장(최고관리자)':officer()?'임원':s.role==='member'?'정회원':s.role==='guest'?'상권 관계자':s.role==='unverified'?'통합 신원 확인 필요':'로그인 전';$('account').append(status);
 if(!authenticated){const a=document.createElement('a');a.className='action';a.href=P.loginUrl();a.textContent='에코디 통합 로그인';$('account').append(a);}
 else{const b=document.createElement('button');b.textContent='로그아웃';b.onclick=async()=>{try{await P.signOut();location.reload()}catch{$('message').textContent='로그아웃 실패'}};$('account').append(b);}
 let sections=memberView()?{'기본계획':basicPlan,'회의안건':agendaTab,'경과보고':progressTab,'예산안':budgetTab,'참가신청':signup,'참석자명단':roster,...(officer()?{'참석관리':attendance,'공개관리':publishTab}:{})}
  :{'기본계획':basicPlan,'회의안건':agendaTab,'참가신청':signup};
 // 총회 당일(또는 생중계 중)에는 「당일 진행」을 맨 앞에 두고 처음 화면으로 연다. 임원은 준비를 위해 항상 볼 수 있다.
 if(showLiveTab()){if(isEventDay())sections={[LIVE_TAB]:liveTab,...sections};else sections[LIVE_TAB]=liveTab;}
 if(!sections[active]){const requested=new URL(location.href).searchParams.get('tab');active=sections[requested]?requested:isEventDay()&&sections[LIVE_TAB]?LIVE_TAB:'기본계획';}
 $('tabs').replaceChildren();$('tabs').dataset.count=String(Object.keys(sections).length);
 for(const name of Object.keys(sections)){const b=document.createElement('button');b.textContent=name;b.setAttribute('aria-pressed',String(active===name));b.onclick=()=>{active=name;const u=new URL(location.href);u.searchParams.set('tab',name);history.replaceState(history.state,'',u);$('message').textContent='';render()};$('tabs').append(b);}
 $('content').innerHTML=sections[active]();
 const bind=(id,fn)=>{const f=$(id);if(f)f.onsubmit=e=>{e.preventDefault();fn(Object.fromEntries(new FormData(f)));}};
 bindInlineEdit();
 bindLive();
 bind('rsvp',v=>{if(v.choice==='참석'&&(!String(v.store||'').trim()||!String(v.name||'').trim())){$('message').textContent='참석 신청은 상호와 이름을 입력해 주세요.';return;}save('rsvp',v,'참가 신청을 저장했습니다.');});
 bind('publicRsvp',async v=>{if(busy)return;busy=true;document.querySelectorAll('#content button').forEach(b=>b.disabled=true);
  try{const r=await P.rpc('cgma_assembly_2026_public_rsvp',{p:{store:String(v.store).trim(),name:String(v.name).trim()}},{auth:false});if(!r?.ok)throw Error('invalid_response');publicDone=r;s.attendingCount=Number(s.attendingCount||0)+1;$('message').textContent='참석 신청이 접수되었습니다.';render();}
  catch(e){const m=String(e?.message||'');$('message').textContent=m.includes('already_registered')?'같은 상호·이름으로 이미 신청되어 있습니다.':m.includes('rsvp_busy')?'신청이 몰리고 있습니다. 잠시 후 다시 시도해 주세요.':m.includes('rsvp_closed')?'참가 신청이 마감되었습니다.':'신청하지 못했습니다. 상호와 이름을 확인한 뒤 다시 시도해 주세요.';}
  finally{busy=false;document.querySelectorAll('#content button').forEach(b=>b.disabled=false);}});
 document.querySelectorAll('[data-budget-view]').forEach(b=>b.onclick=()=>{budgetView=b.dataset.budgetView;const u=new URL(location.href);u.searchParams.set('view',budgetView);history.replaceState(history.state,'',u);render();});
 // 브라우저 팝업(confirm)은 휴대폰·앱 내 브라우저에서 막히므로, 같은 버튼을 한 번 더 눌러 확정한다.
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{if(twice(b,'한 번 더 누르면 저장'))save(b.dataset.action,{person:b.dataset.person,gift:b.dataset.gift})});
 if($('publish'))$('publish').onclick=()=>{if(twice($('publish'),'한 번 더 누르면 공개'))save('publish',{confirm:true},'공개했습니다.')};
 if($('withdraw'))$('withdraw').onclick=()=>{if(twice($('withdraw'),'한 번 더 누르면 공개 취소'))save('withdraw',{confirm:true},'공개를 취소했습니다.')};
}
load();
})();
