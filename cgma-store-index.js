// 2026-12-15 회장 요청: 상권지도 아래 상가명단 — 가나다 탭으로 나눠 보고, 검색하면 바로 찾는다.
// 2026-12-19 회장 요청: 상가 목록을 버튼으로 보이고, 누르면 그 자리에서 세부내용을 펼친다. 정회원·준회원은 탭으로 나눈다(2026-12-29 비회원 추가).
// 데이터는 script.js 의 shops(공개 /api/merchants, 승인된 공개 정보)를 그대로 쓰고, 검색창은 지도 검색(#mapSearch)을 옮겨 와 지도와 명단이 함께 걸러진다.
// 세부내용은 지도 옆 상세(selectShop 이 그리는 #mapDetail)와 같은 내용을 버튼 줄 바로 아래에 보인다. 휴대폰에서는 지도 아래 큰 상세 대신 이 자리에서 본다.
(() => {
  const host = document.getElementById('storeIndex');
  if (!host) return;
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const BASE = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' };
  const TABS = ['전체', 'ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ', 'A-Z', '0-9'];
  const MEMBER_TABS = [['regular', '정회원'], ['associate', '준회원'], ['none', '비회원']];
  const ICON = { food: '🍚', cafe: '☕', life: '🛍', culture: '🎨' };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initial = name => {
    const c = String(name || '').trim().charAt(0);
    const code = c.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) { const ch = CHO[Math.floor((code - 0xAC00) / 588)]; return BASE[ch] || ch; }
    if (/[a-z]/i.test(c)) return 'A-Z';
    return '0-9';
  };
  const allShops = () => { try { return Array.isArray(shops) ? shops : []; } catch { return []; } };
  const memberOf = s => MEMBER_TABS.some(([key]) => key === s?.m) ? s.m : 'none';
  const narrow = () => window.matchMedia('(max-width:860px)').matches;
  let member = 'regular', tab = '전체', open = null; // open = 펼친 상가의 shops 순번

  host.innerHTML = '<div class="store-index-head"><h3>🏪 상가 목록 <b id="storeIndexCount">-</b></h3><div class="store-index-search" id="storeIndexSearch"></div></div>'
    + '<div class="store-index-member" role="group" aria-label="회원 구분" id="storeIndexMember"></div>'
    + '<div class="store-index-tabs" role="group" aria-label="가나다 분류" id="storeIndexTabs"></div>'
    + '<ul class="store-index-list" id="storeIndexList" aria-live="polite"></ul>';
  // 지도 위 검색창을 명단으로 옮긴다(같은 검색이 지도와 명단을 함께 거른다 — 검색창 중복 없음).
  const search = document.getElementById('mapSearch');
  if (search) { search.placeholder = '상호·업종 검색'; document.getElementById('storeIndexSearch').append(search.closest('label') || search); }
  const list = document.getElementById('storeIndexList');

  function columns() {
    const cols = getComputedStyle(list).gridTemplateColumns.split(' ').filter(Boolean).length;
    return Math.max(1, cols || 1);
  }
  function detailHtml(i) {
    const s = allShops()[i];
    const box = document.getElementById('mapDetail');
    const body = box && box.innerHTML.trim() ? box.innerHTML : `<h3>${esc(s?.n)}</h3><p>${esc(s?.t)} · ${esc(s?.a)}</p>`;
    return `<li class="store-index-detail" data-detail-for="${i}"><div class="store-detail-card"><button type="button" class="store-detail-close" data-store-close aria-label="세부내용 닫기">✕</button>${body}</div></li>`;
  }
  function render({ scroll = false } = {}) {
    const q = String(search?.value || '').trim().toLowerCase();
    const found = allShops().map((s, i) => ({ s, i, k: initial(s.n), m: memberOf(s) }))
      .filter(x => !q || [x.s.n, x.s.t, x.s.a].some(v => String(v || '').toLowerCase().includes(q)));
    const byMember = Object.fromEntries(MEMBER_TABS.map(([key]) => [key, found.filter(x => x.m === key)]));
    if (!byMember[member].length) { const other = MEMBER_TABS.find(([key]) => byMember[key].length); if (other) member = other[0]; }
    document.getElementById('storeIndexMember').innerHTML = MEMBER_TABS.map(([key, label]) => `<button type="button" class="${key}" data-store-member="${key}" aria-pressed="${key === member}">${label} <small>${byMember[key].length}</small></button>`).join('');
    const items = byMember[member];
    const counts = Object.fromEntries(TABS.map(t => [t, t === '전체' ? items.length : items.filter(x => x.k === t).length]));
    if (tab !== '전체' && !counts[tab]) tab = '전체';
    document.getElementById('storeIndexTabs').innerHTML = TABS.map(t => `<button type="button" data-store-tab="${t}" aria-pressed="${t === tab}"${counts[t] ? '' : ' disabled'}>${t}</button>`).join('');
    const shown = items.filter(x => tab === '전체' || x.k === tab).sort((a, b) => String(a.s.n).localeCompare(String(b.s.n), 'ko'));
    document.getElementById('storeIndexCount').textContent = shown.length;
    if (!shown.length) { list.innerHTML = '<li class="store-index-empty">🔍 찾는 상가가 없습니다</li>'; return; }
    const buttons = shown.map(x => `<li><button type="button" data-store-index="${x.i}" class="${x.m}" aria-expanded="${x.i === open}"><span class="si-ico" aria-hidden="true">${ICON[x.s.c] || '🏪'}</span><b>${esc(x.s.n)}</b><small>${esc(x.s.t)}</small></button></li>`);
    const at = shown.findIndex(x => x.i === open);
    if (at >= 0) { const cols = columns(); const after = Math.min(shown.length, (Math.floor(at / cols) + 1) * cols); buttons.splice(after, 0, detailHtml(open)); }
    else open = null;
    list.innerHTML = buttons.join('');
    if (at >= 0) {
      // 지도 옆 상세의 「같은 골목에서 함께 보기」 버튼은 이 자리에서 그 상가를 펼친다.
      list.querySelectorAll('.store-index-detail [data-map-related]').forEach(b => { b.removeAttribute('id'); b.addEventListener('click', e => { e.preventDefault(); openStore(Number(b.dataset.mapRelated), { scroll:true }); }); });
      list.querySelectorAll('.store-index-detail [id]').forEach(el => el.removeAttribute('id'));
      if (scroll) list.querySelector('.store-index-detail')?.scrollIntoView({ behavior:'smooth', block:'nearest' });
    }
  }
  function openStore(i, { scroll = false, pan = true } = {}) {
    const s = allShops()[i];
    if (!s) return;
    try { if (typeof selectShop === 'function') selectShop(i, { pan }); } catch {}
    open = i; member = memberOf(s);
    if (tab !== '전체' && initial(s.n) !== tab) tab = '전체';
    render({ scroll });
  }
  host.addEventListener('click', e => {
    const m = e.target.closest('[data-store-member]');
    if (m) { member = m.dataset.storeMember; tab = '전체'; open = null; render(); return; }
    const t = e.target.closest('[data-store-tab]');
    if (t && !t.disabled) { tab = t.dataset.storeTab; render(); return; }
    if (e.target.closest('[data-store-close]')) { const was = open; open = null; render(); list.querySelector(`[data-store-index="${was}"]`)?.focus(); return; }
    const b = e.target.closest('[data-store-index]');
    if (b) { const i = Number(b.dataset.storeIndex); if (open === i) { open = null; render(); } else openStore(i, { scroll:true }); }
  });
  // 휴대폰에서는 지도 아래 큰 상세를 숨기므로, 지도 핀을 누르면 이 목록에서 그 상가를 펼친다.
  try {
    const track = window.trackStoreEvent;
    if (typeof track === 'function') window.trackStoreEvent = function (index, eventType, source) {
      const result = track.apply(this, arguments);
      if (eventType === 'detail_open' && source === 'map_pin' && narrow()) setTimeout(() => openStore(Number(index), { scroll:true, pan:false }), 0);
      return result;
    };
  } catch {}
  search?.addEventListener('input', () => { if (String(search.value || '').trim()) tab = '전체'; render(); });
  let width = innerWidth;
  addEventListener('resize', () => { if (Math.abs(innerWidth - width) > 40 && open !== null) { width = innerWidth; render(); } });
  render();
  try { merchantDirectoryPromise.then(() => setTimeout(() => { open = null; render(); }, 0)); } catch {}

  // 골목형상점가 등록 상가표: 처음엔 10곳만, 「전체 보기」로 펼친다(검색하면 자동으로 모두).
  const regWrap = document.querySelector('.registered-table-wrap'), regSearch = document.getElementById('registeredSearch');
  if (regWrap) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'registered-more';
    regWrap.after(btn);
    const sync = () => {
      const searching = Boolean(String(regSearch?.value || '').trim());
      const total = regWrap.querySelectorAll('tbody tr').length;
      const collapsed = regWrap.dataset.open !== '1' && !searching && total > 10;
      regWrap.classList.toggle('reg-collapsed', collapsed);
      btn.hidden = searching || total <= 10;
      btn.textContent = collapsed ? `▾ 전체 ${total}곳 보기` : '▴ 접기';
    };
    btn.addEventListener('click', () => { regWrap.dataset.open = regWrap.dataset.open === '1' ? '' : '1'; sync(); if (regWrap.dataset.open !== '1') regWrap.scrollIntoView({ block: 'start' }); });
    regSearch?.addEventListener('input', () => setTimeout(sync, 0));
    new MutationObserver(sync).observe(regWrap, { childList: true, subtree: true });
    sync();
  }
})();
