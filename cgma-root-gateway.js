const PREFIX = '/cgma';
const AI_EDUCATION_PREFIX = `${PREFIX}/ai-education`;
const INTERNAL_BOARD_HOST = 'board.internal.ekodi';
const CANONICAL_ORIGIN = 'https://ekodi.kr';
const UPSTREAM_ORIGIN = 'https://cheonggye-market.pages.dev';
const TENANT_READABILITY_VERSION = 'v1';
const TENANT_READABILITY_STYLE = `${CANONICAL_ORIGIN}/shell/user-ui-shell.css?tenant-readability=${TENANT_READABILITY_VERSION}`;
const MOBILE_FIXED_HEADER_SCRIPT = `${CANONICAL_ORIGIN}/shell/mobile-fixed-header.js?tenant-readability=${TENANT_READABILITY_VERSION}`;

function isCgmaPath(pathname) {
  return pathname === PREFIX || pathname.startsWith(`${PREFIX}/`);
}

const ACCOUNTING_NOTICE_PATH = `${PREFIX}/accounting`;
function isAccountingNoticePath(pathname) {
  return pathname === ACCOUNTING_NOTICE_PATH || pathname === ACCOUNTING_NOTICE_PATH + '/';
}
const ACCOUNTING_NOTICE_MARKERS = ['회계공지','연도 선택','연간 총괄','월별 소계','public-accounting-notice.js'];
function accountingUnavailable(status) {
  return new Response('CGMA accounting notice unavailable', { status, headers: {
    'cache-control':'no-store','x-content-type-options':'nosniff',
    'x-ekodi-route':'cgma-accounting-unavailable',
  } });
}
async function delegatedAccountingNoticeResponse(request, env) {
  const method = request.method.toUpperCase();
  if (!['GET','HEAD'].includes(method)) {
    return new Response('Method Not Allowed', { status:405, headers: {
      allow:'GET, HEAD','cache-control':'no-store','x-content-type-options':'nosniff',
      'x-ekodi-route':'cgma-accounting-method-blocked',
    } });
  }
  if (!env?.EKODI_SHARED?.fetch) return accountingUnavailable(503);
  // Public notice uses a minimal credential-free projection. Forward candidate
  // version override only so the guarded 0% Shared Site canary remains truthful.
  const target = new URL('https://ekodi.kr' + ACCOUNTING_NOTICE_PATH);
  const headers = new Headers({ accept:'text/html' });
  const versionOverride = request.headers.get('Cloudflare-Workers-Version-Overrides');
  if (versionOverride) headers.set('Cloudflare-Workers-Version-Overrides',versionOverride);
  let response;
  try {
    response = await env.EKODI_SHARED.fetch(new Request(target,{method,headers,redirect:'manual'}));
  } catch { return accountingUnavailable(502); }
  if (response.status!==200 ||
      response.headers.get('x-ekodi-route')!=='public-accounting-notice' ||
      !String(response.headers.get('content-type')||'').toLowerCase().includes('text/html'))
    return accountingUnavailable(502);
  const outputHeaders = new Headers(response.headers);
  outputHeaders.delete('content-length');
  outputHeaders.set('cache-control','no-store');
  outputHeaders.set('x-content-type-options','nosniff');
  outputHeaders.set('x-ekodi-cgma-delegation','shared-public-accounting');
  if(method==='HEAD') return new Response(null,{status:200,headers:outputHeaders});
  let html;
  try{html=await response.text()}catch{return accountingUnavailable(502)}
  if(!ACCOUNTING_NOTICE_MARKERS.every(marker=>html.includes(marker)))return accountingUnavailable(502);
  return new Response(html,{status:200,headers:outputHeaders});
}

function isMarketingPath(pathname) {
  return pathname === `${PREFIX}/marketing` || pathname.startsWith(`${PREFIX}/marketing/`);
}

function isLivePath(pathname) {
  return pathname === `${PREFIX}/live` || pathname === `${PREFIX}/live/` || pathname === `${PREFIX}/live/index.html`;
}

function isAiEducationPath(pathname) {
  return pathname === AI_EDUCATION_PREFIX || pathname.startsWith(`${AI_EDUCATION_PREFIX}/`);
}

// 2026 motor festival merchant intake is an EKODI-owned page + API (ekodi.kr/cgma/motor-festival-2026/).
const MOTOR_FESTIVAL_PREFIX = `${PREFIX}/motor-festival-2026`;
function isMotorFestivalPath(pathname) {
  return pathname === MOTOR_FESTIVAL_PREFIX || pathname.startsWith(`${MOTOR_FESTIVAL_PREFIX}/`);
}

async function delegatedMotorFestivalResponse(request, env) {
  if (!env?.EKODI_SHARED?.fetch) return new Response('CGMA motor festival unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  try {
    const response = await env.EKODI_SHARED.fetch(request);
    // Only the dedicated EKODI route may answer; never fall back to the Pages SPA for this path.
    if (response?.headers?.get('x-ekodi-route') === 'cgma-motor-festival-2026') return response;
  } catch {}
  return new Response('CGMA motor festival unavailable', { status: 502, headers: { 'cache-control': 'no-store' } });
}

// EKODI 소유 상인회 화면(2026-12-13): 경로 접두사 → EKODI 전용 라우트 표시. 여기서는 그 라우트의 응답만 통과시키고
// Pages SPA로는 절대 보내지 않는다(데이터·권한은 EKODI가 서버에서 확인).
//   /cgma/checkin  행사 현장 출석체크(QR) · /cgma/my  상인회 마이페이지(업무 메뉴 탭)
const EKODI_OWNED_ROUTES = Object.freeze([
  Object.freeze({ prefix: `${PREFIX}/checkin`, route: 'cgma-checkin', label: 'CGMA check-in' }),
  Object.freeze({ prefix: `${PREFIX}/my`, route: 'cgma-my', label: 'CGMA My page' }),
  // 전자문서 검토·서명 화면(2026-12-30): 본인 확인 로그인을 마치고 돌아오는 주소.
  Object.freeze({ prefix: `${PREFIX}/sign`, route: 'cgma-edoc-sign', label: 'CGMA e-sign' }),
]);
function ekodiOwnedRoute(pathname) {
  const path = String(pathname || '');
  if (/^\/cgma\/(?:pass(?:\/(?:my|help|api|app\.js)?)?|join\/?|travel\/?)$/.test(path)) return {route:'cgma-my',label:'CGMA Pass'};
  return EKODI_OWNED_ROUTES.find(r => path === r.prefix || path.startsWith(`${r.prefix}/`)) || null;
}
function isCheckinPath(pathname) { return ekodiOwnedRoute(pathname)?.route === 'cgma-checkin'; }
function isMyPagePath(pathname) { return ekodiOwnedRoute(pathname)?.route === 'cgma-my'; }

async function delegatedEkodiOwnedResponse(request, env, owned) {
  if (!env?.EKODI_SHARED?.fetch) return new Response(`${owned.label} unavailable`, { status: 503, headers: { 'cache-control': 'no-store' } });
  try {
    const response = await env.EKODI_SHARED.fetch(request);
    if (response?.headers?.get('x-ekodi-route') === owned.route) return response;
  } catch {}
  return new Response(`${owned.label} unavailable`, { status: 502, headers: { 'cache-control': 'no-store' } });
}
async function delegatedCheckinResponse(request, env) { return delegatedEkodiOwnedResponse(request, env, EKODI_OWNED_ROUTES[0]); }

function isBoardPath(pathname) {
  return pathname === `${PREFIX}/board` || pathname.startsWith(`${PREFIX}/board/`);
}

function boardBindingRequest(request, host = INTERNAL_BOARD_HOST) {
  const target = new URL(request.url);
  target.protocol = 'https:';
  target.hostname = host;
  target.port = '';
  const headers = new Headers(request.headers);
  headers.set('X-EKODI-Forwarded-Host', new URL(request.url).host);
  return new Request(target.toString(), {
    method: request.method,
    headers,
    body: ['GET','HEAD'].includes(request.method) ? undefined : request.body,
    ...(!['GET','HEAD'].includes(request.method) && request.body ? { duplex:'half' } : {}),
    redirect: 'manual',
  });
}

async function delegatedBoardResponse(request, env) {
  if (!env?.EKODI_BOARD?.fetch) return new Response('CGMA board unavailable', { status: 503 });
  const canonicalHost = new URL(request.url).hostname;
  // Bounded classification only: no URL, tokens, board content or user identities.
  const failures=[];
  const label=host=>host===INTERNAL_BOARD_HOST?'internal':'canonical';
  // Retry only read-only board requests through the canonical host inside the
  // SAME Service Binding. Never re-send POST/PUT/DELETE or use a public fetch.
  const hosts = [INTERNAL_BOARD_HOST];
  if (['GET','HEAD'].includes(request.method.toUpperCase()) && canonicalHost !== INTERNAL_BOARD_HOST) hosts.push(canonicalHost);
  for (const host of hosts) {
    try {
      const response = await env.EKODI_BOARD.fetch(boardBindingRequest(request, host));
      const independent = response?.headers?.get('x-ekodi-board-independent') || '';
      const boardId = response?.headers?.get('x-ekodi-board-id') || '';
      failures.push(`${label(host)}:upstream-${Number(response?.status||0)}:${independent==='true'&&boardId==='site:cgma:main'?'id-ok':'id-missing'}`);
      if (independent === 'true' && boardId === 'site:cgma:main' && response.status < 500) return response;
      const healthUrl = new URL(request.url);
      healthUrl.protocol = 'https:';
      healthUrl.hostname = host;
      healthUrl.port = '';
      healthUrl.pathname = '/cgma/board/api/health';
      healthUrl.search = '';
      healthUrl.hash = '';
      const healthHeaders = new Headers(request.headers);
      healthHeaders.set('X-EKODI-Forwarded-Host', new URL(request.url).host);
      const health = await env.EKODI_BOARD.fetch(new Request(healthUrl, { method:'GET', headers:healthHeaders, redirect:'manual' }));
      const identity = health?.status === 200 ? await health.json().catch(() => null) : null;
      failures.push(`${label(host)}:health-${Number(health?.status||0)}:${identity?.independent===true&&identity?.boardId==='site:cgma:main'&&identity?.siteId==='cgma'?'id-ok':'id-missing'}`);
      if (response.status < 500 && identity?.independent === true && identity?.boardId === 'site:cgma:main' && identity?.siteId === 'cgma') {
        const headers = new Headers(response.headers);
        headers.set('X-EKODI-Board-Independent', 'true');
        headers.set('X-EKODI-Board-Id', 'site:cgma:main');
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      }
    } catch (error) {
      // Do not expose request URLs, Authorization headers, or private board data.
      failures.push(`${label(host)}:binding-exception`);
      console.warn('CGMA board service binding unavailable', label(host));
    }
  }
  return new Response('CGMA board unavailable', { status: 502, headers: {
    'cache-control':'no-store',
    'x-content-type-options':'nosniff',
    'x-ekodi-cgma-board-diagnostic':failures.join(';').slice(0,192)||'unknown',
  } });
}

// 정회원 수입·지출 열람 화면(ekodi.kr/cgma/member/accounting)은 EKODI Shared Site가 제공한다.
// 로그인한 정회원 토큰으로만 자료를 조회하므로 페이지 자체는 그대로 위임한다.
const MEMBER_ACCOUNTING_PATH = `${PREFIX}/member/accounting`;
function isMemberAccountingPath(pathname) {
  return pathname === MEMBER_ACCOUNTING_PATH || pathname === MEMBER_ACCOUNTING_PATH + '/';
}
async function delegatedMemberAccountingResponse(request, env) {
  if (!['GET','HEAD'].includes(request.method)) return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  if (!env?.EKODI_SHARED?.fetch) return new Response('CGMA member accounting unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  try { return await env.EKODI_SHARED.fetch(request); }
  catch { return new Response('CGMA member accounting unavailable', { status: 502, headers: { 'cache-control': 'no-store' } }); }
}

// 2026-12-09 회장 확인: '상인회 관리' → cgma.or.kr/admin 이 옛 콘솔로 열렸음. 관리자 첫 화면도 EKODI 사이트 관리자.
// 옛 콘솔은 /cgma/operations-admin/ 에서만 연다(EKODI 관리자 안의 임베드·딥링크용).
function isOwnerAdminPath(pathname) {
  const path = String(pathname || '');
  return path === `${PREFIX}/admin` || path.startsWith(`${PREFIX}/admin/`);
}

async function delegatedLiveResponse(request, env) {
  if (!env?.EKODI_SHARED?.fetch) return new Response('CGMA live unavailable', { status: 503 });
  try { return await env.EKODI_SHARED.fetch(request); }
  catch { return new Response('CGMA live unavailable', { status: 502 }); }
}

// CGMA survey assets and API are owned by this tenant's existing Pages project.
// Keep authenticated admin stats and response writes on same canonical host.
// frame-src 'self' + style-src 'self': the admin-only 교육 수요조사 통계 drawer (cgma-inline-management.js)
// embeds the same-origin /cgma/admin/?inline=1 workbench and its stylesheet. Without them the browser
// blocked the drawer, so the 접수현황 link opened an empty panel (2026-10-21).
const AI_SURVEY_CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const SURVEY_ASSETS=Object.freeze({
  '/':{upstream:'/ai-education/',html:true,needles:['상인 AI 교육 수요조사','id="survey"','src="./app.js"']},
  '/app.js':{upstream:'/ai-education/app.js',needles:['const questions = [',"document.getElementById('survey')"]},
  '/questions.mjs':{upstream:'/ai-education/questions.mjs',needles:['export const SURVEY_QUESTIONS','교육 희망 기기','교육 희망 장소']},
  '/report/':{upstream:'/ai-education/report/',html:true,needles:['AI 교육 수요조사 통계','id="charts"','src="./app.js"']},
  '/report/app.js':{upstream:'/ai-education/report/app.js',needles:["document.getElementById('charts')",'stats.sections']}
});
const SURVEY_API=Object.freeze({
  '/api/responses':{upstream:'/api/ai-education-responses',methods:['POST','GET']},
  '/api/stats':{upstream:'/api/ai-education-stats',methods:['GET']},
  '/api/share':{upstream:'/api/ai-education-share',methods:['GET','POST','DELETE']}
});
function surveyHeaders(isHtml) {
  return {
    'content-type':isHtml?'text/html; charset=utf-8':'application/javascript; charset=utf-8',
    'cache-control':isHtml?'no-store':'public, max-age=300',
    'x-ekodi-route':'cgma-ai-education-survey',
    'x-ekodi-workspace':'cgma',
    'x-content-type-options':'nosniff',
    'referrer-policy':'no-referrer',
    'x-robots-tag':'noindex, nofollow',
    ...(isHtml?{'content-security-policy':AI_SURVEY_CSP}:{})
  };
}
function unavailableAiEducation(status) {
  return new Response('CGMA AI education unavailable', {status,headers:{
    'cache-control':'no-store','x-content-type-options':'nosniff',
    'x-ekodi-cgma-delegation':'ai-education'
  }});
}
async function proxyAiEducationApi(request,definition){
  let upstream;try{upstream=await fetch(upstreamRequest(request,definition.upstream))}catch{return unavailableAiEducation(502)}
  // Protect against Cloudflare Pages serving a generic HTML fallback on /api.
  if(!String(upstream.headers.get('content-type')||'').toLowerCase().includes('application/json'))return unavailableAiEducation(502);
  const headers=new Headers(upstream.headers);
  headers.delete('content-length');
  headers.set('cache-control','private, no-store, max-age=0');
  headers.set('referrer-policy','no-referrer');
  headers.set('x-ekodi-route','cgma-ai-education-api');
  headers.set('x-ekodi-workspace','cgma');
  headers.set('x-content-type-options','nosniff');
  return new Response(upstream.body,{status:upstream.status,statusText:upstream.statusText,headers});
}
async function delegatedAiEducationResponse(request) {
  const url=new URL(request.url),method=request.method.toUpperCase();
  const relative=url.pathname.slice(AI_EDUCATION_PREFIX.length);
  const api=SURVEY_API[relative];
  if(api){
    if(!api.methods.includes(method))return new Response('Method Not Allowed',{status:405,headers:{allow:api.methods.join(', '),'cache-control':'no-store'}});
    return proxyAiEducationApi(request,api);
  }
  if(!['GET','HEAD'].includes(method)){
    return new Response('Method Not Allowed',{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}});
  }
  if(url.pathname===AI_EDUCATION_PREFIX||relative==='/index.html'||relative==='/report'||relative==='/report/index.html'){
    const destination=new URL(request.url);
    destination.pathname=relative==='/report'||relative==='/report/index.html'?AI_EDUCATION_PREFIX+'/report/':AI_EDUCATION_PREFIX+'/';
    return new Response(null,{status:308,headers:{location:destination.toString(),'cache-control':'no-store','x-ekodi-route':'cgma-ai-education-survey'}});
  }
  const asset=SURVEY_ASSETS[relative];
  if(!asset)return unavailableAiEducation(404);
  let response;
  try{response=await fetch(upstreamRequest(request,asset.upstream))}catch{return unavailableAiEducation(502)}
  if(response.status!==200)return unavailableAiEducation(503);
  const mime=String(response.headers.get('content-type')||'').toLowerCase();
  if(asset.html?!mime.includes('text/html'):!mime.includes('javascript'))return unavailableAiEducation(503);
  if(method==='HEAD')return new Response(null,{status:200,headers:surveyHeaders(asset.html)});
  let body;try{body=await response.text()}catch{return unavailableAiEducation(502)}
  if(!asset.needles.every(marker=>body.includes(marker)))return unavailableAiEducation(503);
  return new Response(body,{status:200,headers:surveyHeaders(asset.html)});
}

async function delegatedOwnerAdminResponse(request, env) {
  if (!env?.EKODI_SHARED?.fetch) return new Response('CGMA owner admin unavailable', { status: 503 });
  try {
    const response = await env.EKODI_SHARED.fetch(request);
    const route = response?.headers?.get('x-ekodi-route') || '';
    if (route === 'workspace-admin' || route === 'admin-workspace-asset') return response;
  } catch {}
  return new Response('CGMA owner admin unavailable', { status: 502 });
}

async function delegatedMarketingResponse(request, env) {
  if (!env?.EKODI_SHARED?.fetch) return null;
  try {
    const response = await env.EKODI_SHARED.fetch(request);
    if (response?.headers?.get('x-ekodi-route') === 'marketing-canonical-projection') return response;
  } catch {}
  return null;
}

function upstreamUrl(requestUrl) {
  const source = new URL(requestUrl);
  const pathname = source.pathname === PREFIX ? '/' : source.pathname.slice(PREFIX.length) || '/';
  const target = new URL(UPSTREAM_ORIGIN);
  target.pathname = pathname;
  target.search = source.search;
  return target;
}

function upstreamRequest(request, overridePath = null) {
  const target = upstreamUrl(request.url);
  if (overridePath) target.pathname = overridePath;
  const headers = new Headers(request.headers);
  headers.set('X-Forwarded-Host', new URL(request.url).host);
  headers.set('X-Forwarded-Prefix', PREFIX);
  headers.delete('Host');
  if (overridePath) headers.delete('cookie');
  return new Request(target, {
    method: request.method,
    headers,
    body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
    ...(!['GET','HEAD'].includes(request.method) && request.body ? { duplex: 'half' } : {}),
    redirect: 'manual',
  });
}
function canonicalLocation(value) {
  if (!value) return '';
  let target;
  try { target = new URL(value, UPSTREAM_ORIGIN); } catch { return value; }
  if (target.origin !== UPSTREAM_ORIGIN) return value;
  const suffix = target.pathname === '/' ? '' : target.pathname;
  const canonical = new URL(`${PREFIX}${suffix}`, CANONICAL_ORIGIN);
  canonical.search = target.search;
  canonical.hash = target.hash;
  return canonical.toString();
}

// Owner decision 2026-10-20: cgma.or.kr is the representative address, so pages
// served at ekodi.kr/cgma point search engines at their cgma.or.kr equivalent.
const PUBLIC_CANONICAL_ORIGIN = 'https://cgma.or.kr';
function publicCanonical(upstreamPath = '/') {
  const path = String(upstreamPath || '/');
  const clean = path === '/index.html' ? '/' : path.replace(/\/index\.html$/, '/');
  return new URL(clean, PUBLIC_CANONICAL_ORIGIN).toString();
}

function rewriteHtml(html, upstreamPath = '/') {
  let next = String(html || '');
  next = next.replace(/(\s(?:href|src|action)=)(["'])(\/[^"']*)\2/gi, (full, prefix, quote, value) => {
    if (value.startsWith('//') || value === '/cgma' || value.startsWith('/cgma/')) return full;
    const rewritten = value === '/' ? '/cgma/' : `/cgma${value}`;
    return `${prefix}${quote}${rewritten}${quote}`;
  });
  next = next.replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '');
  const canonical = `<link rel="canonical" href="${publicCanonical(upstreamPath)}">`;
  const readabilityAssets = `<link rel="stylesheet" href="${TENANT_READABILITY_STYLE}" data-ekodi-tenant-readability-style="${TENANT_READABILITY_VERSION}"><script src="${MOBILE_FIXED_HEADER_SCRIPT}" defer data-ekodi-tenant-mobile-header="${TENANT_READABILITY_VERSION}"></script>`;
  if (/<html\b/i.test(next) && !/data-ekodi-tenant-readability=/i.test(next)) {
    next = next.replace(/<html\b([^>]*)>/i, `<html$1 data-ekodi-tenant-readability="${TENANT_READABILITY_VERSION}">`);
  }
  if (/<\/head>/i.test(next)) {
    const assets = next.includes('data-ekodi-tenant-readability-style=') ? '' : readabilityAssets;
    next = next.replace(/<\/head>/i, `${canonical}${assets}</head>`);
  }
  if (!/data-ekodi-fixed-header=/i.test(next)) {
    next = next.replace(/<header\b([^>]*)>/i, `<header$1 data-ekodi-fixed-header="${TENANT_READABILITY_VERSION}">`);
  }
  // 에코디 소식지 모듈(EKODI-NEWSLETTER-MODULE-001): 상인회 메뉴에 '소식지'(관리자 화면은 '소식지 관리', 마이페이지는
  // '내 소식지 설정') 링크를 단다. 링크는 /sosik/cgma 의 상인회 소식지로 이어진다. 절대 주소라 /cgma 경로 재작성의 대상이 아니다.
  if (/<\/body>/i.test(next) && !/data-ekodi-newsletter-embed=/i.test(next)) {
    next = next.replace(/<\/body>/i, `<script src="${NEWSLETTER_EMBED_SCRIPT}" defer data-ekodi-newsletter-embed="v1"></script></body>`);
  }
  return next;
}
const NEWSLETTER_EMBED_SCRIPT = 'https://ekodi.kr/sosik/embed.js';

function extendCspDirective(csp, name, origin) {
  const parts = String(csp || '').split(';').map(value => value.trim()).filter(Boolean);
  const index = parts.findIndex(part => part === name || part.startsWith(`${name} `));
  if (index < 0) parts.push(`${name} 'self' ${origin}`);
  else if (!parts[index].split(/\s+/).includes(origin)) parts[index] = `${parts[index]} ${origin}`;
  return parts.join('; ');
}

function gatewayHeaders(response) {
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.set('X-EKODI-Route', 'cgma-root-gateway');
  headers.set('X-EKODI-CGMA-Upstream', 'cheonggye-market-pages');
  headers.set('X-EKODI-Tenant-Readability', TENANT_READABILITY_VERSION);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  const csp = headers.get('content-security-policy');
  if (csp) {
    let next = extendCspDirective(csp, 'style-src', CANONICAL_ORIGIN);
    next = extendCspDirective(next, 'script-src', CANONICAL_ORIGIN);
    headers.set('content-security-policy', next);
  }
  return headers;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!isCgmaPath(url.pathname)) return new Response('Not Found', { status: 404 });
    if (isAccountingNoticePath(url.pathname)) return delegatedAccountingNoticeResponse(request,env);
    if (isMemberAccountingPath(url.pathname)) return delegatedMemberAccountingResponse(request, env);
    if (isAiEducationPath(url.pathname)) return delegatedAiEducationResponse(request, env);
    if (isMotorFestivalPath(url.pathname)) return delegatedMotorFestivalResponse(request, env);
    { const owned = ekodiOwnedRoute(url.pathname); if (owned) return delegatedEkodiOwnedResponse(request, env, owned); }
    if (isBoardPath(url.pathname)) return delegatedBoardResponse(request, env);
    if (isLivePath(url.pathname)) return delegatedLiveResponse(request, env);
    if (isOwnerAdminPath(url.pathname)) return delegatedOwnerAdminResponse(request, env);
    if (isMarketingPath(url.pathname)) {
      const delegated = await delegatedMarketingResponse(request, env);
      if (delegated) return delegated;
    }
    if (url.pathname === `${PREFIX}/member-admin` || url.pathname === `${PREFIX}/member-admin/`) {
      const canonical = new URL(`${PREFIX}/admin/member`, CANONICAL_ORIGIN);
      canonical.search = url.search;
      return new Response(null, { status: 308, headers: { Location: canonical.toString(), 'X-EKODI-Route': 'cgma-root-gateway', 'X-EKODI-CGMA-Upstream': 'cheonggye-market-pages' } });
    }

    if (url.pathname === PREFIX) {
      const canonical = new URL(`${PREFIX}/`, CANONICAL_ORIGIN);
      canonical.search = url.search;
      return new Response(null, { status: 308, headers: { Location: canonical.toString(), 'X-EKODI-Route': 'cgma-root-gateway', 'X-EKODI-CGMA-Upstream': 'cheonggye-market-pages' } });
    }

    const response = await fetch(upstreamRequest(request));
    const headers = gatewayHeaders(response);
    const location = response.headers.get('location');
    if (location) headers.set('Location', canonicalLocation(location));

    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    const assemblyPage = [`${PREFIX}/programs/assembly/2026`,`${PREFIX}/programs/assembly/2026/`,`${PREFIX}/programs/assembly/2026/index.html`].includes(url.pathname);
    if (assemblyPage && request.method === 'GET' && !(response.status>=300 && response.status<400)) {
      headers.set('Cache-Control','no-store');
      if(contentType.includes('text/html') && response.ok) {
        const source=await response.text();
        if(source.includes('data-cgma-assembly="2026"')) {
          headers.set('X-EKODI-CGMA-Assembly','2026');
          return new Response(rewriteHtml(source,upstreamUrl(request.url).pathname),{status:response.status,headers});
        }
      }
      headers.set('Content-Type','text/plain; charset=utf-8');
      headers.set('X-EKODI-CGMA-Assembly','unavailable');
      return new Response('정기총회 페이지를 준비하고 있습니다. 상인회 첫 화면으로 자동 이동하지 않습니다.',{status:503,headers});
    }
    if (request.method !== 'HEAD' && contentType.includes('text/html')) {
      const html = rewriteHtml(await response.text(), upstreamUrl(request.url).pathname);
      return new Response(html, { status: response.status, statusText: response.statusText, headers });
    }

    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};

export { PREFIX, UPSTREAM_ORIGIN, upstreamUrl, canonicalLocation, rewriteHtml, publicCanonical, isAccountingNoticePath, delegatedAccountingNoticeResponse, isAiEducationPath, delegatedAiEducationResponse, isBoardPath, delegatedBoardResponse, isLivePath, delegatedLiveResponse, isMarketingPath, delegatedMarketingResponse, isOwnerAdminPath, delegatedOwnerAdminResponse, isCheckinPath, isMyPagePath, ekodiOwnedRoute, delegatedCheckinResponse, isMotorFestivalPath, delegatedMotorFestivalResponse };
