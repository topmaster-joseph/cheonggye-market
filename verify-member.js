// 청계면상인회 정회원 상가 실시간 확인 (cgma.or.kr/verify/)
// 명패 QR → ?id=점포ID 로 들어오면 그 자리에서 상인회 명단(/api/merchants)을 조회해 결과를 보여준다.
(function(){
  const route=value=>window.CGMA_ROUTE?.route?window.CGMA_ROUTE.route(value):value;
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const norm=value=>String(value??'').toLowerCase().replace(/[\s·.\-_()]/g,'');
  const pad=n=>String(n).padStart(2,'0');
  const stamp=date=>`${date.getFullYear()}.${pad(date.getMonth()+1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

  function find(items,query){
    const q=norm(query);if(!q)return [];
    return items.filter(item=>norm(item.name).includes(q)||norm(item.industry).includes(q)).slice(0,8);
  }

  const tel=item=>{const digits=String(item.phone||'').replace(/[^0-9]/g,'');return digits?`<a class="verify-tel" href="tel:${digits}">☎ ${esc(item.phone)}</a>`:''};
  function card(item,checkedAt){
    if(item.membership==='regular'){
      return `<article class="verify-card is-regular">
        <div class="verify-seal" aria-hidden="true"><span>청계면상인회</span><b>정회원</b><small>CGMA</small></div>
        <div class="verify-body">
          <p class="verify-state">✔ 회비를 내고 상권을 함께 가꾸는 가게</p>
          <h2>${esc(item.name)}</h2>
          <p class="verify-meta">${esc(item.industry||'')}${item.address?` · ${esc(item.address)}`:''}</p>
          ${tel(item)}
          <p class="verify-live"><i></i>상인회 명단 실시간 확인 · ${stamp(checkedAt)}</p>
        </div>
      </article>`;
    }
    return `<article class="verify-card is-associate">
      <div class="verify-body">
        <p class="verify-state">준회원 상가 (정회원 아님)</p>
        <h2>${esc(item.name)}</h2>
        <p class="verify-meta">${esc(item.industry||'')}${item.address?` · ${esc(item.address)}`:''}</p>
        ${tel(item)}
        <p class="verify-live"><i></i>상인회 명단 실시간 확인 · ${stamp(checkedAt)}</p>
        <a class="verify-join" href="${route('/member?apply=1')}">정회원 가입 안내 →</a>
      </div>
    </article>`;
  }

  function notFound(query){
    return `<article class="verify-card is-missing"><div class="verify-body">
      <p class="verify-state">상인회 명단에서 찾지 못했습니다</p>
      <h2>“${esc(query)}”</h2>
      <p class="verify-meta">상호가 다르게 등록되어 있을 수 있어요. 짧게 다시 검색해 보세요.<br>정회원 명패가 있는데 여기서 확인되지 않으면 상인회(010-3501-8542)로 알려 주세요.</p>
      <a class="verify-join" href="${route('/member?apply=1')}">우리 가게 가입 신청 →</a>
    </div></article>`;
  }

  async function load(){
    const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),12000);
    try{
      const response=await fetch(route('/api/merchants'),{signal:ctrl.signal});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'load_failed');
      return {items:data.items||[],degraded:Boolean(data.degraded)};
    }finally{clearTimeout(timer)}
  }

  async function start(){
    const result=$('verifyResult'),input=$('verifyInput'),form=$('verifyForm'),count=$('verifyCount');
    const home=$('verifyHome');if(home)home.href=route('/');
    if(!result||!form||!input)return;
    let items=[];
    try{
      const data=await load();items=data.items;
      const regular=items.filter(item=>item.membership==='regular').length;
      if(count)count.textContent=`현재 정회원 ${regular}곳`;
      if(data.degraded)result.insertAdjacentHTML('beforebegin','<p class="verify-warn">명단 서버 응답이 늦어 기본 명단으로 보여드리고 있습니다.</p>');
    }catch(error){
      result.innerHTML='<p class="verify-warn">지금 명단을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>';return;
    }
    const show=query=>{
      const now=new Date();const found=find(items,query);
      result.innerHTML=found.length?found.map(item=>card(item,now)).join(''):notFound(query);
    };
    const params=new URLSearchParams(location.search);
    const id=params.get('id');
    if(id){
      const item=items.find(row=>row.id===id);
      result.innerHTML=item?card(item,new Date()):notFound(id);
      if(item)input.value=item.name;
    }else if(params.get('q')){input.value=params.get('q');show(input.value)}
    form.addEventListener('submit',event=>{event.preventDefault();if(input.value.trim())show(input.value.trim())});
  }

  window.CGMA_VERIFY={find,card,notFound,norm};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
