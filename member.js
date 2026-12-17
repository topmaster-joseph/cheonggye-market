import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const CORE=`${SUPABASE_URL}/functions/v1/core-api`;
const MEMBERSHIP=`${SUPABASE_URL}/functions/v1/membership-api`;
const ACCESS=`${SUPABASE_URL}/functions/v1/access-api`;
const TENANT='cheonggye';
const SITE='cgma';
const route=value=>window.CGMA_ROUTE?.route(value)||value;
const absolute=value=>window.CGMA_ROUTE?.absolute(value)||new URL(route(value),location.origin).toString();
const AUTH_REDIRECT=absolute('/member?apply=1');
const AUTH_HUB=`https://ekodi.kr/auth/?site=${encodeURIComponent(SITE)}&return_to=${encodeURIComponent(AUTH_REDIRECT)}`;
const MARKETING_RETURN='https://marketing.ekodi.kr/';
const sb=createClient(SUPABASE_URL,PUBLISHABLE_KEY,{auth:{detectSessionInUrl:true,persistSession:true}});

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
let stores=[];let selectedStore=null;let activeApprovedStore=null;let activeApprovedStoreName='';

function show(id,on=true){const el=$(id);if(el)el.classList.toggle('hide',!on)}
function status(id,text,type=''){const el=$(id);if(!el)return;el.textContent=text;el.className=`status${type?` ${type}`:''}`;el.classList.remove('hide')}
function hideStatus(id){const el=$(id);if(el)el.classList.add('hide')}
function setStage(stage){document.querySelectorAll('.progress-item').forEach(item=>{const n=Number(item.dataset.stage);item.classList.toggle('active',n===stage);item.classList.toggle('done',n<stage);item.setAttribute('aria-current',n===stage?'step':'false')});const label={1:'회원가입 · 로그인',2:'정회원 신청',3:'승인 확인',4:'가게·AI 연결'};const current=$('progressCurrent');if(current)current.textContent=`현재 ${stage}단계 · ${label[stage]}`;}
async function session(){const {data}=await sb.auth.getSession();return data.session}
async function api(base,path,options={}){const s=await session();if(!s)throw new Error('login_required');const headers={apikey:PUBLISHABLE_KEY,Authorization:`Bearer ${s.access_token}`,...(options.headers||{})};if(options.body&&!headers['content-type'])headers['content-type']='application/json';const r=await fetch(`${base}${path}`,{...options,headers,cache:'no-store'});const text=await r.text();let data={};try{data=text?JSON.parse(text):{}}catch{data={raw:text}}if(!r.ok){const e=new Error(data.error||`http_${r.status}`);e.data=data;e.status=r.status;throw e}return data;}

async function consumeCentralHandoff(){
  const hash=new URLSearchParams(location.hash.replace(/^#/,''));
  const tokenHash=hash.get('ekodi_token');
  if(!tokenHash)return false;
  const type=hash.get('ekodi_type')||'email';
  history.replaceState({},document.title,location.pathname+location.search);
  try{
    const {error}=await sb.auth.verifyOtp({token_hash:tokenHash,type});
    if(error)throw error;
    return true;
  }catch(e){
    console.error('EKODI central handoff',e);
    status('loginStatus','통합인증 연결이 만료되었거나 이미 사용되었습니다. 다시 로그인해 주세요.','error');
    return false;
  }
}

function openAuthHub(){
  status('loginStatus','Google 무료 로그인을 위해 EKODI 통합인증센터로 이동합니다.');
  location.assign(AUTH_HUB);
}
function marketingWorkspaceUrl(storeId){
  const id=String(storeId||'').trim();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return '';
  const target=new URL('https://ekodi.kr/auth/');
  target.searchParams.set('site','marketing');
  target.searchParams.set('workspace',`store:${id.toLowerCase()}`);
  target.searchParams.set('return_to',MARKETING_RETURN);
  return target.href;
}
function setMarketingStore(storeId,storeName=''){
  activeApprovedStore=storeId||null;
  activeApprovedStoreName=storeName||'승인된 내 점포';
  if($('marketingStoreName'))$('marketingStoreName').textContent=activeApprovedStoreName;
  if(activeApprovedStore){show('serviceCard',true);setStage(4);}
}

async function loadSiteAccess(){return api(ACCESS,`/me?site=${encodeURIComponent(SITE)}`)}
async function updateAdminEntry(s){
  show('memberAdminEntry',false);
  if(!s)return false;
  try{
    const response=await fetch(route('/api/admin-session'),{headers:{Authorization:`Bearer ${s.access_token}`},cache:'no-store'});
    const result=await response.json().catch(()=>({}));
    const allowed=response.ok&&result.allowed===true;
    show('memberAdminEntry',allowed);
    return allowed;
  }catch{return false;}
}
function storeRegistryState(){return document.querySelector('input[name="storeRegistryState"]:checked')?.value||'existing';}
function applicationData(){
  return {
    storeRegistryState:storeRegistryState(),
    applicantName:$('applicantName').value.trim(),
    applicantPhone:$('applicantPhone').value.trim(),
    storeName:$('storeNameApply').value.trim(),
    businessType:$('businessType').value.trim(),
    storeAddress:$('storeAddressApply').value.trim(),
    businessNumber:$('businessNumber').value.trim(),
    applicantRole:$('applicantRole').value,
    openedAt:$('openedAt').value,
    note:$('accessNote').value.trim()
  };
}
function validateApplication(d){
  if(!d.applicantName||!d.applicantPhone||!d.storeName||!d.businessType||!d.storeAddress||!d.businessNumber||!d.applicantRole)return '필수 항목을 모두 입력해 주세요.';
  const phoneDigits=d.applicantPhone.replace(/\D/g,'');
  if(phoneDigits.length<10||phoneDigits.length>11)return '연락처를 정확히 입력해 주세요.';
  if(d.businessNumber.replace(/\D/g,'').length!==10)return '사업자등록번호 10자리를 확인해 주세요.';
  if(!$('membershipConsent').checked)return '개인정보 수집·이용과 정관·회비 안내 확인에 동의해 주세요.';
  return '';
}
function buildApplicationNote(d){
  return [
    '[청계면상인회 정회원 신청]',
    `점포 명단 상태: ${d.storeRegistryState==='new'?'명단에 없는 신규 점포':'기존 상가 명단 점포'}`,
    `신청자 성명: ${d.applicantName}`,
    `연락처: ${d.applicantPhone}`,
    `운영 상가명: ${d.storeName}`,
    `업종: ${d.businessType}`,
    `상가 주소: ${d.storeAddress}`,
    `사업자등록번호: ${d.businessNumber}`,
    `신청자 역할: ${d.applicantRole}`,
    `영업 시작일: ${d.openedAt||'미입력'}`,
    `건의·확인 메모: ${d.note||'없음'}`,
    '개인정보·정관·회비 안내 확인: 동의'
  ].join('\n');
}
let sharedJoin=null;
async function sharedJoinCall(action,p={}){
 const {data,error}=await sb.rpc('cgma_new_member_application',{p_action:action,p});
 if(error||!data||typeof data.enabled!=='boolean')throw Error('membership_intake_unavailable');
 return data;
}
async function requestSiteAccess(){
  const button=$('requestAccess');
  const d=applicationData();
  const errorMessage=validateApplication(d);
  if(errorMessage)return status('accessRequestStatus',errorMessage,'warn');
  button.disabled=true;
  try{
    const {data:verified,error:identityError}=await sb.rpc('cgma_member_join_identity');
    if(identityError||verified!==true){status('accessRequestStatus','먼저 에코디 로그인 계정의 본인 이메일 인증을 완료해 주세요.','warn');return;}
    const intake=await sharedJoinCall('submit',{name:d.applicantName,phone:d.applicantPhone.replace(/[^0-9]/g,''),storeName:d.storeName,consent:true});
    if(intake.enabled&&!['pending','completed'].includes(intake.status))throw Error('membership_intake_unavailable');
    const note=buildApplicationNote(d);
    const result=await api(ACCESS,'/request',{method:'POST',body:JSON.stringify({site:SITE,tenant:TENANT,role:'member',note,business_name:d.storeName,contact_phone:d.applicantPhone,business_number:d.businessNumber})});
    if(result.already_authorized){status('accessRequestStatus','정회원 계정 연결이 완료되어 있습니다. 별도 연결 신청은 필요하지 않습니다.');return;}
    const submittedNewStore=d.storeRegistryState==='new';
    status('accessRequestStatus',intake.enabled?'본인 인증 계정으로 가입 신청을 접수했습니다. 실제 회비 납부 및 가입 승인 후 이 계정에 정회원 권한이 연결됩니다.':result.already_pending?'이미 정회원 신청이 접수되어 검수 중입니다.':submittedNewStore?'정회원 신청과 신규 점포 정보가 함께 접수되었습니다. 임원 검수 후 점포 등록과 정회원 권한 연결을 진행합니다.':'본인 인증 계정으로 정회원 신청이 접수되었습니다. 관리자 승인과 동시에 계정 연결이 완료됩니다.');
    setStage(3);
  }catch(e){status('accessRequestStatus',e.message==='unauthorized'?'Google 로그인을 다시 확인해 주세요.':'가입 접수 또는 계정 심사 요청을 확인하지 못했습니다. 다시 제출해도 동일 접수는 중복 생성되지 않습니다. 입력 내용이 다른 경우 담당 관리자에게 확인해 주세요.','error')}
  finally{button.disabled=false}
}

// 목록에 없는 점포: 그 자리에서 상호·사업자번호·매장 전화·대표자 정보를 받아 신규 점포 가입신청 (2026-12-08).
// 접수는 access-api(role=store_owner) — 임원이 승인하면 점포가 만들어지고 신청자 계정에 연결된다.
function showNewStoreForm(on){
  const form=$('newStoreForm');if(!form)return;form.classList.toggle('hide',!on);if(!on)return;
  const q=$('storeSearch').value.trim();
  if(q&&!$('nsName').dataset.touched)$('nsName').value=q;
  if(!$('nsOwner').value)$('nsOwner').value=$('displayName').value.trim();
  if(!$('nsOwnerPhone').value)$('nsOwnerPhone').value=$('phone').value.trim();
}
export function newStoreData(get){
  return{store:get('nsName'),bizNo:get('nsBizNo'),storePhone:get('nsStorePhone'),type:get('nsType'),owner:get('nsOwner'),ownerPhone:get('nsOwnerPhone'),address:get('nsAddress')};
}
export function validateNewStore(d,consent){
  if(!d.store||!d.bizNo||!d.storePhone||!d.owner||!d.ownerPhone)return '상호, 사업자등록번호, 매장 전화번호, 대표자 성명·연락처를 모두 입력해 주세요.';
  if(d.bizNo.replace(/\D/g,'').length!==10)return '사업자등록번호 10자리를 확인해 주세요.';
  const sp=d.storePhone.replace(/\D/g,'');if(sp.length<8||sp.length>11)return '매장 전화번호를 확인해 주세요.';
  const op=d.ownerPhone.replace(/\D/g,'');if(op.length<10||op.length>11)return '대표자 연락처를 확인해 주세요.';
  if(!consent)return '개인정보 수집·이용에 동의해 주세요.';
  return '';
}
export function newStoreNote(d){
  return['[청계면상인회 신규 점포 가입신청]','점포 명단 상태: 명단에 없는 신규 점포',`운영 상가명: ${d.store}`,`사업자등록번호: ${d.bizNo}`,`매장 전화: ${d.storePhone}`,`업종: ${d.type||'미입력'}`,`상가 주소: ${d.address||'미입력'}`,`대표자명: ${d.owner}`,`대표자 연락처: ${d.ownerPhone}`,'개인정보 수집·이용: 동의'].join('\n');
}
async function requestNewStore(){
  const d=newStoreData(id=>$(id).value.trim());
  const err=validateNewStore(d,$('nsConsent').checked);
  if(err)return status('nsStatus',err,'warn');
  const button=$('nsSubmit');button.disabled=true;
  try{
    const r=await api(ACCESS,'/request',{method:'POST',body:JSON.stringify({site:SITE,tenant:TENANT,role:'store_owner',note:newStoreNote(d),business_name:d.store,contact_phone:d.ownerPhone,business_number:d.bizNo})});
    if(!r.request&&!r.already_pending)throw new Error('not_recorded');status('nsStatus',r.already_pending?'이미 같은 신청이 접수되어 검수 중입니다.':'신규 점포 가입신청이 접수되었습니다. 임원 승인 후 점포가 등록되고 이 계정에 연결됩니다.');
  }catch(e){status('nsStatus',e.message==='login_required'||e.message==='unauthorized'?'Google 로그인을 다시 확인해 주세요.':'신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.','error')}
  finally{button.disabled=false}
}
document.getElementById('nsName')?.addEventListener('input',e=>{e.target.dataset.touched='1'});

async function loadStores(){const r=await fetch(`${CORE}/public/stores?tenant=${TENANT}`,{cache:'no-store'});if(!r.ok)throw new Error('stores_failed');const d=await r.json();stores=d.stores||[];renderStores();}
function renderStores(){const q=$('storeSearch').value.trim().toLowerCase();const list=stores.filter(s=>!q||`${s.name} ${s.public_address||''}`.toLowerCase().includes(q));$('storeList').innerHTML=list.map(s=>`<button class="store ${selectedStore?.id===s.id?'active':''}" data-id="${esc(s.id)}"><b>${esc(s.name)}</b><small>${esc(s.public_address||'주소 확인 중')}</small></button>`).join('')||(q?'<div class="status warn">목록에 없는 점포입니다. 아래에서 바로 신규 점포 가입신청을 할 수 있습니다.</div>':'<div class="status warn">등록된 점포가 없습니다. 아래에서 신규 점포 가입신청을 할 수 있습니다.</div>');showNewStoreForm(!list.length);$('storeList').querySelectorAll('.store').forEach(b=>{b.setAttribute('aria-pressed',String(selectedStore?.id===b.dataset.id));b.onclick=()=>{selectedStore=selectedStore?.id===b.dataset.id?null:stores.find(s=>s.id===b.dataset.id);/* 2026-12-12: 선택한 가게를 한 번 더 누르면 선택 해제 */$('claimStore').disabled=!selectedStore;renderStores();hideStatus('claimStatus');};});}

async function loadClaims(){
  const d=await api(MEMBERSHIP,'/mine');
  const claims=d.claims||[];
  if(d.profile){$('displayName').value=d.profile.display_name||'';$('phone').value=d.profile.phone||'';}
  show('claimsCard',true);
  const label={pending:'점포 연결 대기',approved:'점포 연결 완료',rejected:'반려',withdrawn:'철회'};
  $('claims').innerHTML=claims.length?claims.map(c=>`<div class="claim"><div class="row claim-head"><b>${esc(c.store?.name||'점포')}</b><span class="badge ${esc(c.status)}">${label[c.status]||esc(c.status)}</span></div><p class="subtle">${esc(c.store?.slug||'')} · ${new Date(c.requested_at).toLocaleDateString('ko-KR')}</p>${c.admin_note?`<p class="subtle">확인 메모: ${esc(c.admin_note)}</p>`:''}${c.status==='approved'?`<button class="ghost connect" data-store="${esc(c.store_id)}">이 가게 AI 혜택 보기</button>`:''}${c.status==='pending'?`<button class="secondary withdraw" data-id="${esc(c.id)}">신청 철회</button>`:''}</div>`).join(''):'<div class="status">정회원 승인이 완료되었습니다. 위 「내 가게 연결」에서 가게를 선택해 신청해 주세요.</div>';
  $('claims').querySelectorAll('.connect').forEach(b=>b.onclick=()=>{
    const claim=claims.find(c=>String(c.store_id)===String(b.dataset.store));
    setMarketingStore(b.dataset.store,claim?.store?.name||'승인된 내 점포');
    $('serviceCard').scrollIntoView({behavior:'smooth',block:'start'});
    hideStatus('serviceStatus');
  });
  $('claims').querySelectorAll('.withdraw').forEach(b=>b.onclick=async()=>{try{await api(MEMBERSHIP,'/withdraw',{method:'POST',body:JSON.stringify({claim_id:b.dataset.id})});await loadClaims()}catch{status('claimStatus','철회 처리에 실패했습니다.','error')}});
  const firstApproved=claims.find(c=>c.status==='approved');
  if(firstApproved&&!activeApprovedStore)setMarketingStore(firstApproved.store_id,firstApproved.store?.name||'승인된 내 점포');
  if(firstApproved)show('serviceCard',true);
  setStage(4);
}

// Every visible label follows the account's real membership state, so an approved member is never shown as a free member.
const MEMBER_STATE={
  signedOut:{top:'상인회 회원가입',kicker:'MEMBER SIGN UP',title:'청계면상인회<br>회원가입',lead:'EKODI 통합인증 이메일 아이디로 바로 가입하고, 정회원 신청까지 한 번에 접수합니다. 이미 회원이면 아래 ‘Google 로그인’ 또는 ‘이메일 로그인’을 누르세요.',account:'FREE MEMBER · GOOGLE VERIFIED'},
  free:{top:'무료회원 · 정회원 신청',kicker:'FREE MEMBER',title:'무료회원으로 로그인했습니다.',lead:'상인회 정회원이 되려면 아래에서 심사에 필요한 정보만 입력해 신청해 주세요.',account:'FREE MEMBER · GOOGLE VERIFIED'},
  pending:{top:'무료회원 · 정회원 심사 중',kicker:'FREE MEMBER · 심사 중',title:'정회원 신청을<br>검토하고 있습니다.',lead:'임원 검수가 끝나면 같은 계정으로 내 가게를 연결할 수 있습니다.',account:'FREE MEMBER · 정회원 심사 중'},
  member:{top:'정회원 · 내 가게',kicker:'REGULAR MEMBER',title:'정회원 승인 완료,<br>이제 내 가게를 연결하세요.',lead:'승인된 점포에는 내 가게 관리와 Marketing AI Basic이 정회원 혜택으로 제공됩니다.',account:'정회원 · GOOGLE VERIFIED'}
};
const DEFAULT_LEAD=$('memberHeroLead')?.textContent||'';
function applyMemberState(key){const s=MEMBER_STATE[key]||MEMBER_STATE.signedOut;const set=(id,v,html)=>{const n=$(id);if(n)html?n.innerHTML=v:n.textContent=v};set('memberTopStatus',s.top);set('memberHeroKicker',s.kicker);set('memberHeroTitle',s.title,true);set('memberHeroLead',s.lead||DEFAULT_LEAD);set('accountKicker',s.account);document.body.dataset.memberState=key}
async function authorizedUI(){applyMemberState('member');show('accessCard',false);show('storeCard',true);setStage(4);try{await Promise.all([loadStores(),loadClaims()])}catch{status('claimStatus','회원 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.','error')}}
function unregisteredUI(s,access={}){show('storeCard',false);show('claimsCard',false);show('serviceCard',false);show('accessCard',true);$('accessEmail').textContent=s.user.email||'Google 로그인 계정';const pending=access.status==='pending';applyMemberState(pending?'pending':'free');$('accessCopy').textContent=pending?'정회원 신청이 접수되어 임원 검수 중입니다.':'무료 로그인은 완료되었습니다. 정회원 심사에 필요한 정보만 추가로 입력해 주세요.';if(pending){status('accessRequestStatus','정회원 신청이 이미 접수되어 검수 중입니다. 승인되면 같은 계정으로 바로 이용할 수 있습니다.');$('requestAccess').disabled=true;setStage(3)}else{setStage(2)}}

async function signedInUI(s){
  signupMode(false);
  show('loginCard',false);show('accountCard',true);$('accountEmail').textContent=s.user.email||s.user.user_metadata?.full_name||'Google 계정';
  await updateAdminEntry(s);
  if(!$('applicantName').value)$('applicantName').value=s.user.user_metadata?.full_name||s.user.user_metadata?.name||'';
  if(!$('applicantPhone').value&&s.user.phone)$('applicantPhone').value=s.user.phone;
  try{
    const access=await loadSiteAccess();
    sharedJoin=await sharedJoinCall('read');
    const newApplicant=sharedJoin.enabled&&sharedJoin.kind==='same_day_member';
    const accountAllowed=access.status==='active'||access.status==='pre_registered';
    if(accountAllowed&&newApplicant){
      // An account's access registry is not by itself proof of paid CGMA membership.
      // Keep new applicants pending until both receipts, active account and fresh
      // verified roster link refer to the same store. Existing members without a
      // new application keep their prior account workflow.
      let confirmed=false;
      if(access.status==='active'&&['pending','completed'].includes(sharedJoin.status)&&sharedJoin.joiningFeeConfirmed===true&&sharedJoin.annualFeeConfirmed===true&&sharedJoin.accountApproved===true&&sharedJoin.storeId&&location.origin==='https://ekodi.kr'){
        try{
          const response=await fetch('/api/control/storage/google/cheonggye-members/self',{headers:{authorization:'Bearer '+s.access_token},credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
          const proof=await response.json();
          confirmed=response.ok&&proof?.status==='confirmed'&&proof.membership==='regular'&&proof.profile?.storeId===sharedJoin.storeId;
        }catch{}
      }
      if(confirmed){await authorizedUI();return;}
      unregisteredUI(s,{status:'pending'});
      status('accessRequestStatus','가입 접수 기록 있음 · 가입비 '+(sharedJoin.joiningFeeConfirmed?'확인':'미확인')+' · 2027년도 연회비 '+(sharedJoin.annualFeeConfirmed?'확인':'미확인')+' · 정회원 명부 및 관리자 승인 확인 대기');
      return;
    }
    if(accountAllowed)await authorizedUI();
    else {
      unregisteredUI(s,access);
      if(sharedJoin.enabled){
        const waiting=['pending','completed'].includes(sharedJoin.status)&&sharedJoin.kind==='same_day_member';
        if(waiting){
          status('accessRequestStatus','가입 접수 기록 있음 · 가입비 '+(sharedJoin.joiningFeeConfirmed?'확인':'미확인')+' · 2027년도 연회비 '+(sharedJoin.annualFeeConfirmed?'확인':'미확인')+' · 관리자 승인 별도');
          setStage(3);
        }
        // Older pending access requests may not yet have a matching receipt record.
        if(access.status==='pending'&&!waiting)$('requestAccess').disabled=false;
        if(autoRequestAfterSignup&&access.status!=='pending'&&!waiting){autoRequestAfterSignup=false;await requestSiteAccess();}
      }else if(autoRequestAfterSignup&&access.status!=='pending'){autoRequestAfterSignup=false;await requestSiteAccess();}
    }
  }catch{show('accessCard',true);show('storeCard',false);status('accessRequestStatus','정회원 권한 확인에 실패했습니다. 잠시 후 다시 시도해 주세요.','error');setStage(2)}
}
async function signedOutUI(){sharedJoin=null;applyMemberState('signedOut');show('memberAdminEntry',false);show('loginCard',false);show('accountCard',false);show('accessCard',true);signupMode(true);show('storeCard',false);show('claimsCard',false);show('serviceCard',false);setStage(1);}

// ── 비로그인 상인회 회원가입(2026-12-12 회장 요청) ──
// EKODI 통합인증(같은 Supabase Auth)의 이메일 아이디·비밀번호로 가입하고, 메일 인증코드를 확인하면
// 그 자리에서 로그인되어 위에 입력한 정회원 신청이 자동으로 접수된다. 비밀번호는 Supabase Auth만 보관한다.
const IDENTITY=`${SUPABASE_URL}/functions/v1/identity-api`;
const EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let signupStage='form';let autoRequestAfterSignup=false;let checkedEmail='';
const suEmail=()=>String($('suEmail')?.value||'').trim().toLowerCase();
function signupMode(on){
  show('signupAccount',on);show('accessGoogleNote',!on);
  $('accessStepNo').textContent=on?'1':'2';
  $('accessTitle').textContent=on?'상인회 회원가입':'정회원 신청';
  $('accessCopy').textContent=on?'EKODI 통합인증 이메일 아이디와 비밀번호를 정하고, 상인회 가입에 필요한 정보를 함께 입력해 주세요.':'무료 로그인은 완료되었습니다. 정회원 심사에 필요한 정보만 추가로 입력해 주세요.';
  const first=document.querySelector('.progress-item[data-stage="1"] span');if(first)first.textContent=on?'회원가입':'로그인';
  if(!on){signupStage='form';show('suOtpRow',false);}
  $('requestAccess').textContent=on?(signupStage==='otp'?'인증코드 확인하고 가입 완료':'인증메일 받고 가입신청'):'정회원 신청 제출';
}
async function identityPost(path,body){
  const r=await fetch(IDENTITY+path,{method:'POST',headers:{apikey:PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify(body)});
  const data=await r.json().catch(()=>({}));
  if(r.status===429)throw new Error('조회가 많습니다. 잠시 후 다시 시도해 주세요.');
  if(!r.ok)throw new Error(data.error==='invalid_email'?'올바른 이메일 주소를 입력해 주세요.':data.error==='invalid_input'?'성명과 연락처를 정확히 입력해 주세요.':'지금은 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  return data;
}
async function checkEmail(){
  const email=suEmail();const state=$('suEmailState');
  if(!EMAIL_RE.test(email)){state.textContent='올바른 이메일 주소를 입력해 주세요.';state.dataset.tone='warn';return false;}
  state.textContent='확인 중…';state.dataset.tone='';
  try{const {available}=await identityPost('/email/availability',{email});
    checkedEmail=available?email:'';
    state.textContent=available?'사용할 수 있는 이메일 아이디입니다.':'이미 가입된 이메일입니다. ‘이메일 로그인’ 또는 ‘비밀번호 찾기’를 이용해 주세요.';
    state.dataset.tone=available?'ok':'warn';return available;
  }catch(e){state.textContent=e.message;state.dataset.tone='warn';return null;}
}
function signupError(error){
  const msg=String(error?.message||'');
  if(/already registered|already been registered|user_already_exists/i.test(msg))return '이미 가입된 이메일입니다. ‘이메일 로그인’ 또는 ‘비밀번호 찾기’를 이용해 주세요.';
  if(/invalid.*otp|token.*(expired|invalid)|otp_expired/i.test(msg))return '인증코드가 맞지 않거나 만료되었습니다. ‘다시 받기’로 새 코드를 받아 주세요.';
  if(/rate limit|too many|429/i.test(msg))return '요청이 많습니다. 잠시 후 다시 시도해 주세요.';
  if(/weak|password/i.test(msg))return '비밀번호를 12자 이상, 다른 곳에서 쓰지 않는 것으로 정해 주세요.';
  return '가입을 처리하지 못했습니다. 입력 내용을 확인하고 다시 시도해 주세요.';
}
async function signupSubmit(){
  const button=$('requestAccess');
  const email=suEmail(),password=$('suPassword').value,password2=$('suPassword2').value;
  const d=applicationData();
  if(!EMAIL_RE.test(email))return status('accessRequestStatus','이메일 아이디를 정확히 입력해 주세요.','warn');
  if(signupStage==='form'){
    if(password.length<12)return status('accessRequestStatus','비밀번호는 12자 이상으로 정해 주세요.','warn');
    if(password!==password2)return status('accessRequestStatus','비밀번호 확인이 일치하지 않습니다.','warn');
  }
  const errorMessage=validateApplication(d);
  if(errorMessage)return status('accessRequestStatus',errorMessage,'warn');
  button.disabled=true;
  try{
    if(signupStage==='form'){
      if(checkedEmail!==email){const ok=await checkEmail();if(ok===false)return status('accessRequestStatus','이미 가입된 이메일입니다. ‘이메일 로그인’ 또는 ‘비밀번호 찾기’를 이용해 주세요.','warn');}
      const {data,error}=await sb.auth.signUp({email,password,options:{emailRedirectTo:AUTH_HUB,data:{full_name:d.applicantName}}});
      if(error)throw error;
      // 인증메일 확인 없이 바로 로그인되는 설정이면 가입을 진행하지 않는다(EKODI 통합인증과 같은 안전장치).
      if(data?.session){await sb.auth.signOut({scope:'local'}).catch(()=>{});throw new Error('email_confirmation_not_enforced');}
      if(data?.user&&Array.isArray(data.user.identities)&&!data.user.identities.length)throw new Error('already registered');
      signupStage='otp';show('suOtpRow',true);$('requestAccess').textContent='인증코드 확인하고 가입 완료';$('suOtp').focus();
      status('accessRequestStatus',`${email}로 인증메일을 보냈습니다. 메일의 6자리 인증코드를 입력하고 ‘가입 완료’를 눌러 주세요(스팸함도 확인).`);
      return;
    }
    const token=String($('suOtp').value||'').trim();
    if(!/^\d{6,8}$/.test(token))return status('accessRequestStatus','메일로 받은 숫자 인증코드를 입력해 주세요.','warn');
    autoRequestAfterSignup=true;
    const {data,error}=await sb.auth.verifyOtp({email,token,type:'signup'});
    if(error){autoRequestAfterSignup=false;throw error;}
    if(!data?.session||!data?.user?.email_confirmed_at){autoRequestAfterSignup=false;throw new Error('confirmed_email_session_required');}
    $('suPassword').value='';$('suPassword2').value='';$('suOtp').value='';
    status('accessRequestStatus','가입이 완료되었습니다. 정회원 신청을 접수하고 있습니다…');
  }catch(e){status('accessRequestStatus',signupError(e),'error');}
  finally{button.disabled=false;}
}
async function resendSignup(){
  const email=suEmail();if(!EMAIL_RE.test(email))return status('accessRequestStatus','이메일 아이디를 먼저 입력해 주세요.','warn');
  try{const {error}=await sb.auth.resend({type:'signup',email,options:{emailRedirectTo:AUTH_HUB}});if(error)throw error;status('accessRequestStatus','인증메일을 다시 보냈습니다. 받은 편지함과 스팸함을 확인해 주세요.');}
  catch(e){status('accessRequestStatus',signupError(e),'error');}
}
async function findId(){
  const out=$('fiResult');const name=$('fiName').value.trim(),phone=$('fiPhone').value.trim();
  if(name.length<2||phone.replace(/\D/g,'').length<9){out.textContent='성명과 연락처를 입력해 주세요.';return;}
  out.textContent='찾는 중…';
  try{const {emails=[]}=await identityPost('/email/find',{site:SITE,name,phone});
    out.textContent=emails.length?`가입 이메일: ${emails.join(', ')} — 이 아이디로 ‘이메일 로그인’하거나, 비밀번호가 기억나지 않으면 ‘비밀번호 찾기’를 눌러 주세요. (Google로 가입했다면 ‘Google 로그인’)`:'일치하는 가입 정보가 없습니다. 상인회 가입신청 때 입력한 성명·연락처인지 확인해 주세요.';
  }catch(e){out.textContent=e.message;}
}
function hubWith(param,value){const u=new URL(AUTH_HUB);u.searchParams.set(param,value);return u.href;}
$('suCheck').onclick=checkEmail;
$('suEmail').addEventListener('input',()=>{if(suEmail()!==checkedEmail){checkedEmail='';$('suEmailState').dataset.tone='';}});
$('suResend').onclick=resendSignup;
$('suGoogle').onclick=openAuthHub;
$('suEmailLogin').onclick=()=>location.assign(hubWith('ekodi_email_mode','login'));
$('suReset').onclick=()=>location.assign(hubWith('ekodi_email_action','reset'));
$('suFindId').onclick=()=>{const box=$('findIdBox');const open=box.classList.contains('hide');show('findIdBox',open);$('suFindId').setAttribute('aria-expanded',String(open));if(open)$('fiName').focus();};
$('fiSubmit').onclick=findId;
// ── 가입 동의 전 정관·회비 확인(2026-12-13 회장 요청): 정관은 사이트 자료(bylaws)의 현재 원문을 불러온다 ──
function bylawsHtml(text){
  const lines=String(text||'').replace(/\r/g,'').split('\n');let html='',list=[];
  const flush=()=>{if(list.length){html+=`<ul>${list.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;list=[];}};
  for(const raw of lines){const line=raw.trim();if(!line){flush();continue}
    if(line.startsWith('# ')){flush();html+=`<h3>${esc(line.slice(2))}</h3>`;continue}
    if(line.startsWith('## ')||line.startsWith('### ')){flush();html+=`<h4>${esc(line.replace(/^#+\s*/,''))}</h4>`;continue}
    if(/^[-•]\s+/.test(line)){list.push(line.replace(/^[-•]\s+/,''));continue}
    flush();const m=line.match(/^(제\d+조(?:의\d+)?\([^)]*\))\s*(.*)$/);html+=m?`<p><b>${esc(m[1])}</b> ${esc(m[2])}</p>`:`<p>${esc(line)}</p>`;}
  flush();return html;
}
let bylawsLoaded=false;
async function loadBylaws(){
  if(bylawsLoaded)return;bylawsLoaded=true;const box=$('bylawsBody');
  try{const r=await fetch(route('/api/resources?id=bylaws'),{cache:'no-store'});const data=await r.json();const body=data?.item?.body;if(!r.ok||!body)throw new Error('empty');box.innerHTML=bylawsHtml(body);}
  catch{bylawsLoaded=false;box.innerHTML='정관을 불러오지 못했습니다. 아래 ‘새 창에서 정관 전체 보기’를 눌러 확인해 주세요.';}
}
$('bylawsLink').href=route('/resource?id=bylaws');
$('bylawsDoc').addEventListener('toggle',()=>{if($('bylawsDoc').open)loadBylaws();});
$('googleLogin').onclick=openAuthHub;
$('requestAccess').onclick=async()=>{if(await session())return requestSiteAccess();return signupSubmit();};
$('logout').onclick=async()=>{await sb.auth.signOut();await signedOutUI()};
document.querySelectorAll('input[name="storeRegistryState"]').forEach(input=>input.addEventListener('change',()=>{const isNew=storeRegistryState()==='new';show('newStoreHint',isNew);$('storeNameApply').placeholder=isNew?'신규 상호명 직접 입력':'상호명';$('storeAddressApply').placeholder=isNew?'신규 점포의 무안군 청계면 이하 주소':'무안군 청계면 이하 주소';}));
$('storeSearch').addEventListener('input',renderStores);
$('newStoreForm').addEventListener('submit',ev=>{ev.preventDefault();requestNewStore()});
$('claimStore').onclick=async()=>{if(!selectedStore)return;const displayName=$('displayName').value.trim(),phone=$('phone').value.trim();if(!displayName||!phone)return status('claimStatus','점포 연결 확인을 위해 이름과 연락처를 입력해 주세요.','warn');$('claimStore').disabled=true;try{const d=await api(MEMBERSHIP,'/claim',{method:'POST',body:JSON.stringify({store_id:selectedStore.id,display_name:displayName,phone,note:$('claimNote').value.trim()})});status('claimStatus',d.already_pending?'이미 점포 연결 승인 대기 중입니다.':'점포 연결 신청을 접수했습니다.');setStage(4);await loadClaims()}catch(e){status('claimStatus',e.message==='already_store_member'?'이미 연결된 점포입니다.':e.message==='name_phone_required'?'이름과 연락처를 입력해 주세요.':'신청을 처리하지 못했습니다.','error')}finally{$('claimStore').disabled=false}};
$('activateService').onclick=()=>{
  if(!activeApprovedStore)return status('serviceStatus','승인된 점포를 먼저 선택해 주세요.','warn');
  const target=marketingWorkspaceUrl(activeApprovedStore);
  if(!target)return status('serviceStatus','점포 식별정보를 확인하지 못했습니다. 다시 로그인해 주세요.','error');
  status('serviceStatus',`${activeApprovedStoreName||'승인된 점포'}의 Marketing AI Basic 공간으로 안전하게 이동합니다.`);
  location.assign(target);
};

setStage(1);
await consumeCentralHandoff();
const {data:{session:initial}}=await sb.auth.getSession();if(initial)await signedInUI(initial);else await signedOutUI();
sb.auth.onAuthStateChange(async(event,s)=>{if(event==='SIGNED_IN'&&s)await signedInUI(s);if(event==='SIGNED_OUT')await signedOutUI()});
