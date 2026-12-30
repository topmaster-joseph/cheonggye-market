import { aliasTarget, authRedirectTarget, isOperationsAdminPath, proxyAlias } from './_shared/cgma-host-alias.js';
import { noticePreview } from './api/notices.js';
const LEGACY_PUBLIC_HOST = 'cgma.ekodi.kr';
const PUBLIC_HOST = 'cgma.or.kr';
const PUBLIC_WWW_HOST = 'www.cgma.or.kr';
const PLATFORM_BASE = 'https://cgma.or.kr';
// Owner decision 2026-10-20: cgma.or.kr is the representative (canonical) address.
const CANONICAL_ORIGIN = 'https://cgma.or.kr';

export function canonicalFor(pathname) {
  const path = String(pathname || '/');
  const clean = path === '/index.html' ? '/' : path.replace(/\/index\.html$/, '/');
  return new URL(clean, CANONICAL_ORIGIN).toString();
}

export function retiredAiHostTarget(url) {
  const marketing = /^\/(?:index\.html|ai\/?|market-ai(?:\.html)?\/?)?$/i.test(url.pathname) && !url.searchParams.has('ekodi_invite');
  const target = new URL(marketing ? '/cgma/marketing' : '/cgma' + url.pathname, 'https://ekodi.kr');
  target.search = url.search;
  return target.toString();
}

class CanonicalHead {
  constructor(href) { this.href = href; }
  element(element) {
    element.append(`<link rel="canonical" href="${this.href}">`, { html: true });
  }
}

class SetText {
  // Never name this field `text`: Workers reads handler.text as a callback and throws.
  constructor(value) { this.value = value; }
  element(element) { element.setInnerContent(this.value); }
}

class SetContent {
  constructor(content) { this.content = content; }
  element(element) { element.setAttribute('content', this.content); }
}

class RemoveElement {
  element(element) { element.remove(); }
}

function platformRedirect(url) {
  const suffix = url.pathname === '/' || url.pathname === '/index.html' ? '/' : url.pathname;
  const target = new URL(`${PLATFORM_BASE}${suffix === '/' ? '/' : suffix}`);
  target.search = url.search;
  return Response.redirect(target.toString(), 308);
}

function shouldEnhanceMerchantDirectory(pathname) {
  return pathname === '/' || pathname === '/index.html' || pathname === '/admin' || pathname === '/admin/' || pathname === '/admin/index.html';
}

class MerchantDirectoryHead {
  element(element) {
    element.append('<script src="/merchant-directory-web.js?v=20260912-openfreemap-v5" defer></script>', { html: true });
  }
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();
  if (host === LEGACY_PUBLIC_HOST) return platformRedirect(url);
  if (host === PUBLIC_WWW_HOST) {
    const target = new URL(url.pathname + url.search, `https://${PUBLIC_HOST}`);
    return Response.redirect(target.toString(), 308);
  }

  // Legacy Pages console lives at /operations-admin/ (cgma.or.kr/admin is the EKODI site admin).
  // ekodi.kr/cgma/operations-admin/?inline=1 (EKODI 통합 관리자 iframe)도 게이트웨이를 거쳐 pages.dev로 오므로
  // 호스트와 무관하게 같은 관리자 HTML을 준다. Functions가 있으면 _redirects 200 재작성이 적용되지 않는다.
  if (isOperationsAdminPath(url.pathname) && context.env?.ASSETS) {
    const rest = url.pathname.replace(/^\/operations-admin/, '') || '/';
    return context.env.ASSETS.fetch(new Request(new URL('/admin' + rest + url.search, url.origin).toString(), context.request));
  }
  if (host === PUBLIC_HOST) {
    const login = authRedirectTarget(url.pathname, url.search);
    if (login) return Response.redirect(login, 302);
    const target = aliasTarget(url.pathname, url.search);
    if (target) return proxyAlias(context.request, target);
  }

  // 소유자 결정 2026-12-24: cgma.ai.ekodi.kr은 쓰지 않는다. 모든 주소를 ekodi.kr/cgma/ 아래로 보낸다.
  if (host === 'cgma.ai.ekodi.kr') return Response.redirect(retiredAiHostTarget(url), 308);

  const invite = url.searchParams.get('ekodi_invite');
  const isRoot = url.pathname === '/' || url.pathname === '/index.html';
  if (isRoot && invite && /^[a-f0-9]{64}$/i.test(invite)) {
    const target = new URL('/client/', url.origin); target.searchParams.set('ekodi_invite', invite); return Response.redirect(target.toString(), 302);
  }

  // Notice deep links (/notices/<id>) are rendered by the home page script. Serve the home
  // document explicitly: with 404.html present Pages no longer falls back to index.html.
  const noticeDeepLink = /^\/notices\/[^/]+\/?$/.test(url.pathname) && (context.request.method === 'GET' || context.request.method === 'HEAD') && context.env?.ASSETS;
  const response = noticeDeepLink
    ? await context.env.ASSETS.fetch(new Request(new URL('/', url.origin).toString(), { method: context.request.method, headers: context.request.headers }))
    : await context.next();
  if (!String(response.headers.get('content-type') || '').includes('text/html')) return response;
  // Every page declares its cgma.or.kr address; page-level canonical tags are replaced.
  let rewriter = new HTMLRewriter()
    .on('link[rel="canonical"]', new RemoveElement())
    .on('head', new CanonicalHead(canonicalFor(url.pathname)));
  if (shouldEnhanceMerchantDirectory(url.pathname)) rewriter = rewriter.on('head', new MerchantDirectoryHead());
  // A shared notice link previews that notice, not the generic home title.
  const noticeId = noticeDeepLink ? Number(url.pathname.match(/^\/notices\/(\d+)\/?$/)?.[1] || 0) : 0;
  const preview = noticeId ? await noticePreview(context.env.cheonggye_market_notices, noticeId) : null;
  if (preview) {
    rewriter = rewriter
      .on('title', new SetText(`${preview.title} | 청계면상인회`))
      .on('meta[property="og:title"]', new SetContent(preview.title))
      .on('meta[property="og:description"]', new SetContent(preview.description))
      .on('meta[name="description"]', new SetContent(preview.description))
      .on('meta[property="og:url"]', new SetContent(canonicalFor(url.pathname)));
  }
  return rewriter.transform(response);
}
