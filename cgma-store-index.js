// 2026-12-15 회장 요청: 상권지도 아래 상가명단 — 가나다 탭으로 나눠 보고, 검색하면 바로 찾고, 누르면 지도에서 보여 준다.
// 데이터는 script.js 의 shops(공개 /api/merchants, 승인된 공개 정보)를 그대로 쓰고, 검색창은 지도 검색(#mapSearch)을 옮겨 와 지도와 명단이 함께 걸러진다.
(() => {
  const host = document.getElementById('storeIndex');
  if (!host) return;
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const BASE = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' };
  const TABS = ['전체', 'ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ', 'A-Z', '0-9'];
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
  let tab = 'ㄱ'; // 처음엔 ㄱ, 검색하면 전체에서 찾는다

  host.innerHTML = '<div class="store-index-head"><h3>🏪 상가명단 <b id="storeIndexCount">-</b></h3><div class="store-index-search" id="storeIndexSearch"></div></div>'
    + '<div class="store-index-tabs" role="tablist" aria-label="가나다 분류" id="storeIndexTabs"></div>'
    + '<ul class="store-index-list" id="storeIndexList" aria-live="polite"></ul>';
  // 지도 위 검색창을 명단으로 옮긴다(같은 검색이 지도와 명단을 함께 거른다 — 검색창 중복 없음).
  const search = document.getElementById('mapSearch');
  if (search) { search.placeholder = '상호·업종 검색'; document.getElementById('storeIndexSearch').append(search.closest('label') || search); }

  function render() {
    const q = String(search?.value || '').trim().toLowerCase();
    const items = allShops().map((s, i) => ({ s, i, k: initial(s.n) }))
      .filter(x => !q || [x.s.n, x.s.t, x.s.a].some(v => String(v || '').toLowerCase().includes(q)));
    const counts = Object.fromEntries(TABS.map(t => [t, t === '전체' ? items.length : items.filter(x => x.k === t).length]));
    if (tab !== '전체' && !counts[tab]) tab = '전체';
    document.getElementById('storeIndexTabs').innerHTML = TABS.map(t => `<button type="button" role="tab" data-store-tab="${t}" aria-selected="${t === tab}"${counts[t] ? '' : ' disabled'}>${t}${t === '전체' ? ` <small>${counts[t]}</small>` : ''}</button>`).join('');
    const shown = items.filter(x => tab === '전체' || x.k === tab).sort((a, b) => String(a.s.n).localeCompare(String(b.s.n), 'ko'));
    document.getElementById('storeIndexCount').textContent = shown.length;
    document.getElementById('storeIndexList').innerHTML = shown.length
      ? shown.map(x => `<li><button type="button" data-store-index="${x.i}" class="${esc(x.s.m)}"><span class="si-ico" aria-hidden="true">${ICON[x.s.c] || '🏪'}</span><b>${esc(x.s.n)}</b><small>${esc(x.s.t)}</small>${x.s.m === 'regular' ? '<i class="si-badge" title="정회원">정</i>' : ''}</button></li>`).join('')
      : '<li class="store-index-empty">🔍 찾는 상가가 없습니다</li>';
  }
  host.addEventListener('click', e => {
    const t = e.target.closest('[data-store-tab]');
    if (t && !t.disabled) { tab = t.dataset.storeTab; render(); return; }
    const b = e.target.closest('[data-store-index]');
    if (b) {
      const i = Number(b.dataset.storeIndex);
      try { if (typeof selectShop === 'function') selectShop(i); } catch {}
      document.getElementById('marketMap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
  search?.addEventListener('input', () => { if (String(search.value || '').trim()) tab = '전체'; render(); });
  render();
  try { merchantDirectoryPromise.then(() => setTimeout(render, 0)); } catch {}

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
