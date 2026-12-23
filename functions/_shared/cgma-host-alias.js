// Owner decision 2026-12-06: cgma.or.kr is the outside address, ekodi.kr/cgma is the
// single internal source. On cgma.or.kr this layer serves EKODI-owned surfaces
// (site admin, board, live, delegated pages, shared shell/API) from ekodi.kr while the
// browser keeps showing cgma.or.kr. Static Pages content stays local (same source as
// ekodi.kr/cgma, which the cgma-root-gateway serves from these Pages).
export const ALIAS_HOST = 'cgma.or.kr';
export const INTERNAL_ORIGIN = 'https://ekodi.kr';
export const INTERNAL_PREFIX = '/cgma';
const LOOP_HEADER = 'x-ekodi-cgma-alias';

// cgma.or.kr/<p>  ->  ekodi.kr/cgma/<p>   (tenant surfaces owned by EKODI Shared Site)
const TENANT_DELEGATED = [
  /^\/(?:pass(?:\/(?:my|help|api|app\.js)?)?|travel\/?|join\/?)$/,
  /^\/admin(?:\/|$)/,
  /^\/board(?:\/|$)/,
  /^\/live(?:\/|$)/,
  /^\/ai-education(?:\/|$)/,
  /^\/motor-festival-2026(?:\/|$)/,
  /^\/accounting\/?$/,
  /^\/member\/accounting(?:\/|$)/,
  // 2026-12-19: 상인회 마이페이지(정회원 신청 승인 등 업무 탭). ekodi.kr/cgma/admin/<키> 가 /cgma/my/?tab=<키> 로 보내므로
  // cgma.or.kr/my 도 같은 화면이어야 한다(없으면 '페이지를 찾을 수 없습니다').
  /^\/my(?:\/|$)/,
  /^\/marketing(?:\/|$)/,
  /^\/edocs?(?:\/|$)/,
];
// cgma.or.kr/<p>  ->  ekodi.kr/<p>   (platform roots the EKODI admin/shell request relatively)
const PLATFORM_ROOTS = [
  /^\/o2o-qr-vendor\.js$/,
  /^\/cgma(?:\/|$)/,
  /^\/shell\//,
  /^\/_ekodi\//,
  /^\/__ekodi\//,
  /^\/workspace-admin\.(?:css|js)$/,
  /^\/workspace-api\//,
  /^\/marketing-connect-api(?:\/|$)/,
  // 2026-12-23: 마이페이지 「내 가게」의 게시·예약(가게 AI 발행 API). 권한·구독 상품은 발행 API가 요청마다 확인한다.
  /^\/marketing-publish-api(?:\/|$)/,
  /^\/storage\//,
  /^\/tenant-finance-admin\.js$/,
  /^\/sosik(?:\/|$)/,
];
// Pages Functions own these /api endpoints on cgma.or.kr; every other /api path is EKODI's.
const PAGES_API = new Set(['admin-market-interventions','admin-session','admin-store-health','ai-education-responses','ai-education-share','ai-education-stats','festival-booths-admin','festival-booths','festival-coupon-merchants-admin','festival-coupon-merchants','ip-archive','ip-share','ip-shares','merchants','news','notices','parking-petition','resources','schedule','site-mode','store-events','store-experiments']);
function isPlatformApi(path) {
  const m = /^\/api\/([^/?#]+)/.exec(path);
  return Boolean(m) && !PAGES_API.has(m[1].replace(/\.js$/, ''));
}

// EKODI 화면이 상대주소로 부르는 통합 로그인은 ekodi.kr에서만 연다(상인회 다른 화면과 같은 방식).
export function authRedirectTarget(pathname, search = '') {
  const path = String(pathname || '');
  return /^\/auth(?:\/|$)/.test(path) ? `${INTERNAL_ORIGIN}${path}${search}` : null;
}

export function aliasTarget(pathname, search = '') {
  const path = String(pathname || '/');
  // Use the already provisioned /cgma/my/* service binding even on older gateways.
  const pass = path.match(/^\/(?:cgma\/)?(pass(?:\/(?:my|help|api|app\.js)?)?|travel\/?|join\/?)$/);
  if (pass) return INTERNAL_ORIGIN + INTERNAL_PREFIX + '/my/' + pass[1] + search;
  if (TENANT_DELEGATED.some(re => re.test(path))) return `${INTERNAL_ORIGIN}${INTERNAL_PREFIX}${path}${search}`;
  if (PLATFORM_ROOTS.some(re => re.test(path)) || isPlatformApi(path)) return `${INTERNAL_ORIGIN}${path}${search}`;
  return null;
}

// The legacy Pages operations console stays reachable for the embedded workbench.
export function isOperationsAdminPath(pathname) {
  return /^\/operations-admin(?:\/|$)/.test(String(pathname || ''));
}

export function publicLocation(location) {
  if (!location) return location;
  try {
    const target = new URL(location, INTERNAL_ORIGIN);
    if (target.origin !== INTERNAL_ORIGIN) return location;
    if (target.pathname === INTERNAL_PREFIX || target.pathname.startsWith(`${INTERNAL_PREFIX}/`)) {
      const rest = target.pathname.slice(INTERNAL_PREFIX.length) || '/';
      return `https://${ALIAS_HOST}${rest}${target.search}${target.hash}`;
    }
    return location;
  } catch { return location; }
}

export async function proxyAlias(request, target, fetchImpl = fetch) {
  if (request.headers.get(LOOP_HEADER)) return new Response('CGMA alias loop blocked', { status: 508, headers: { 'cache-control': 'no-store' } });
  const method = request.method.toUpperCase();
  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.delete('cookie'); // ekodi.kr uses bearer tokens; never forward cgma.or.kr cookies
  headers.set(LOOP_HEADER, '1');
  headers.set('x-forwarded-host', ALIAS_HOST);
  const upstream = await fetchImpl(new Request(target, {
    method, headers, redirect: 'manual',
    body: ['GET', 'HEAD'].includes(method) ? undefined : request.body,
    ...(!['GET', 'HEAD'].includes(method) && request.body ? { duplex: 'half' } : {}),
  }));
  const out = new Headers(upstream.headers);
  const loc = out.get('location');
  if (loc) out.set('location', publicLocation(loc));
  out.delete('set-cookie');
  out.set('x-ekodi-cgma-alias', 'ekodi.kr');
  return new Response(method === 'HEAD' ? null : upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}
