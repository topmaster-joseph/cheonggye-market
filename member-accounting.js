// 정회원 마이페이지 '수입·지출' 탭.
// 정회원: EKODI 공통 회계 모듈(총괄표·세부내역·통장현황)을 열람 모드로 띄운다.
// 그 밖의 방문자: 총무가 공개한 연도의 항목별 합계(공개 요약)만 보여 준다.
const root = document.getElementById('cgmaAccountingRoot');
const ORIGIN = 'https://ekodi.kr';
const API = '/storage/api/control/storage/google/cheonggye-accounting';
const UI = '/cgma/admin/assets/cgma-accounting-ui.js?v=accounting-20261221-saving';
const SESSION_KEY = 'sb-renzehysxirjilvdxacv-auth-token';
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
// 2026-12-20 회장 요청: cgma.or.kr 마이페이지에서도 「세부내역 열기」로 나가지 않고 총괄표·세부내역을 탭으로 바로.
// cgma.or.kr 의 /storage/·/cgma/ 는 ekodi.kr 로 같은 주소처럼 이어진다(functions/_shared/cgma-host-alias.js, Authorization 전달).
const ALIAS_HOSTS = ['cgma.or.kr'];
const sameOrigin = location.origin === ORIGIN || local || ALIAS_HOSTS.includes(location.hostname);
const won = value => `${Number(value || 0).toLocaleString('ko-KR')}원`;
const kstYear = () => new Date(Date.now() + 9 * 3600 * 1000).getUTCFullYear();
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; };

function token() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return '';
    const value = JSON.parse(raw), session = value?.currentSession || value?.session || value;
    const access = String(session?.access_token || ''), expires = Number(session?.expires_at || 0);
    return access && (!expires || expires > Math.floor(Date.now() / 1000) + 30) ? access : '';
  } catch { return ''; }
}

function section(title, part) {
  const wrap = el('div', 'acc-pub-table');
  const table = el('table'), head = el('tr');
  for (const label of [title, '예산', '결산']) head.append(el('th', '', label));
  table.append(head);
  for (const item of part?.items || []) {
    const row = el('tr');
    row.append(el('td', '', item.name), el('td', 'num', won(item.budget)), el('td', 'num', won(item.actual)));
    table.append(row);
  }
  const total = el('tr', 'total');
  total.append(el('td', '', '합계'), el('td', 'num', won(part?.budget)), el('td', 'num', won(part?.actual)));
  table.append(total); wrap.append(table);
  return wrap;
}

let mode = '', serial = 0;
async function publicSummary(note, year = kstYear()) {
  mode = 'public';
  const request = ++serial;
  const box = el('div', 'acc-pub');
  // 2026-12-20 회장 요청: 연도는 고르는 칸 대신 탭 버튼(작년·올해·내년, 예: 2025·2026·2027).
  const bar = el('div', 'acc-pub-bar'), years = el('div', 'acc-pub-years');
  years.setAttribute('role', 'tablist'); years.setAttribute('aria-label', '연도');
  for (const y of [kstYear() - 1, kstYear(), kstYear() + 1]) {
    const button = el('button', '', `${y}년`); button.type = 'button'; button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(y === Number(year))); button.dataset.year = String(y);
    button.addEventListener('click', () => { if (y !== Number(year)) publicSummary(note, y); });
    years.append(button);
  }
  bar.append(years);
  if (note) bar.append(el('span', 'acc-pub-note', note));
  box.append(bar);
  const body = el('div', 'acc-pub-body'); body.append(el('p', 'subtle', '불러오는 중…')); box.append(body);
  root.replaceChildren(box);
  let data = null;
  try {
    const response = await fetch(`${sameOrigin ? '' : ORIGIN}${API}/public-summary?year=${year}`, { headers: { accept: 'application/json' }, cache: 'no-store' });
    data = response.ok ? await response.json() : null;
  } catch { data = null; }
  if (request !== serial) return;
  body.replaceChildren();
  if (!data?.ok) { const retry = el('button', 'btn secondary', '다시 불러오기'); retry.type = 'button'; retry.addEventListener('click', () => publicSummary(note, year)); body.append(el('p', 'subtle', '회계자료를 불러오지 못했습니다.'), retry); return; }
  if (!data.published) { body.append(el('p', 'subtle', `${year}년 공개 자료가 아직 없습니다.`)); return; }
  const cards = el('div', 'acc-pub-cards');
  for (const [label, value, tone] of [['총수입', data.income?.actual, 'in'], ['총지출', data.expense?.actual, 'out'], ['현재 잔액', data.balance, 'bal']]) {
    const card = el('div', `acc-pub-card ${tone}`); card.append(el('span', '', label), el('b', '', won(value))); cards.append(card);
  }
  body.append(cards, section('수입', data.income), section('지출', data.expense));
}

async function start() {
  if (!root) return;
  const access = token();
  if (access && sameOrigin) {
    if (mode === 'member') return;
    mode = 'member';
    root.replaceChildren(el('p', 'subtle', '불러오는 중…'));
    const fallback = text => { if (mode === 'member') publicSummary(text); };
    root.addEventListener('cgma-accounting-error', event => {
      const { status, code } = event.detail || {};
      if (status === 401) fallback('다시 로그인하면 세부내역이 보입니다.');
      else if (code === 'CGMA_ACCOUNTING_MEMBER_REQUIRED') fallback('세부내역은 정회원만 볼 수 있습니다.');
    });
    try {
      const { mountCgmaAccounting } = await import(UI);
      // 2026-12-23 회장 지시: 마이페이지(틀 안, embed=my) 「예산안」은 관리자라도 읽기만 — 수정은 사이트관리 「수입·지출 관리」에서.
      const inMyPage = new URLSearchParams(location.search).get('embed') === 'my';
      await mountCgmaAccounting({ root, getToken: async () => token(), viewAs: inMyPage ? 'member' : 'auto' });
    } catch { fallback('세부내역을 불러오지 못했습니다.'); }
    return;
  }
  if (mode === 'public') return;
  if (access && !sameOrigin) {
    await publicSummary('');
    const link = el('a', 'btn secondary', '세부내역 열기'); link.href = `${ORIGIN}/cgma/member/?tab=accounting`;
    root.querySelector('.acc-pub-bar')?.append(link);
    return;
  }
  await publicSummary('세부내역은 정회원 로그인 후 볼 수 있습니다.');
}

// ?tab=accounting 또는 #accounting 으로 들어오면 이 탭을 바로 연다(옛 /member/accounting 주소의 도착지).
function openRequestedTab() {
  const wanted = new URLSearchParams(location.search).get('tab') === 'accounting' || location.hash === '#accounting';
  if (!wanted) return;
  let tries = 0;
  const pick = () => {
    const tab = document.getElementById('member-tab-accountingCard');
    if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click();
    if (++tries < 12) setTimeout(pick, 400);
  };
  pick();
}

// 화면 안에서 로그인·회원가입을 마친 뒤 탭을 누르면 정회원 화면으로 다시 판단한다.
document.getElementById('memberCompactTabs')?.addEventListener('click', event => {
  if (event.target?.id === 'member-tab-accountingCard' && mode === 'public' && token()) start();
});
start();
openRequestedTab();
