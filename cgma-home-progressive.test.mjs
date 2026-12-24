import test from 'node:test';
import './cgma-responsive-home.test.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const index=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('./cgma-user-ui.css',import.meta.url),'utf8');
const auth=readFileSync(new URL('./central-auth-bridge.js',import.meta.url),'utf8');
const homeNav=readFileSync(new URL('./cgma-home-nav.js',import.meta.url),'utf8');

test('homepage exposes compact progressive services',()=>{
  assert.ok((index.match(/data-home-section=/g)||[]).length>=8,'category tabs and original service shortcuts should share navigation state');
  const services=index.match(/<div class="home-services"[\s\S]*?<\/div>/)?.[0]||'';
  assert.ok(services);
  assert.equal(services.includes('<p'),false);
  assert.equal(index.includes('quick-start'),false);
  assert.ok(index.includes('cgma-home-nav.js?v=20261130-header-v3'));
});

test('association site has no language picker (Korean only, 2026-12-02 owner decision)',()=>{
  assert.equal(index.includes('language-picker'),false);
  assert.equal(index.includes('id="siteLanguage"'),false);
  assert.equal(index.includes('cgma-i18n.js'),false);
});

test('membership apply is not a header button (CGMA-HEADER-UNIFY-001); body links keep the sign-in rule',()=>{
  assert.doesNotMatch(index,/data-member-apply/);
  assert.ok(auth.includes("link.matches('[data-auth-only]')"));
  assert.ok(auth.includes('link.hidden=!signedIn'));
  assert.ok(auth.includes("label.textContent=signedIn?'내 가게':'회원'"));
});

test('menu navigation reveals only the selected content group',()=>{
  assert.ok(homeNav.includes('function setCollapsed()'));
  assert.ok(homeNav.includes('function activateHomeGroup('));
  assert.ok(homeNav.includes("'market-map':['market-map','registered-market']"));
  assert.ok(homeNav.includes("member:['join','join-form']"),'2026-12-23: 홈페이지는 일반인용 — 회원 로그인·회원 안내는 마이페이지로');
  assert.ok(homeNav.includes("const HASH_ALIASES={login:'join','member-notice':'join'}"),'예전 #login 주소 호환');
  assert.ok(homeNav.includes("event.target.closest('a[href^=\"#\"]')"));
});

test('progressive navigation has hidden-state, deep-link and accessibility guards',()=>{
  assert.match(css,/body\.cgma-user-page main > section\[hidden\]\{display:none!important\}/);
  assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(homeNav,/function hashTargetId\(/);
  assert.match(homeNav,/catch\{return '';\}/);
  assert.match(homeNav,/window\.addEventListener\('hashchange'/);
  assert.match(homeNav,/link\.setAttribute\('aria-current','location'\)/);
  assert.match(homeNav,/link\.removeAttribute\('aria-current'\)/);
});

test('human-centered homepage keeps legacy identity and sends pass to Cheonggye platform',()=>{
  assert.match(index,/cgma-photo-hero/);
  assert.match(index,/cgma-legacy-art/);
  assert.match(index,/cgma-legacy-banner\.webp/);
  assert.match(index,/청계패스 안내/);
  assert.match(index,/서비스 준비 중/);
  assert.match(index,/https:\/\/ekodi\.kr\/cheonggye\/pass/);
  assert.match(index,/cgma-home-redesign\.css\?v=20261015-human-home-v1/);
  assert.match(index,/data-home-only/);
  assert.match(index,/id="heroAll"/);
  assert.match(index,/id="heroBenefits"/);
  assert.match(homeNav,/homeOnlySections\.forEach\(section=>\{section\.hidden=true;/);
  assert.match(homeNav,/section\.hidden=section\.hasAttribute\('data-legacy-hidden'\)/);
  assert.match(index,/loading="lazy" decoding="async"/);
  assert.match(index,/href="member"/);
});

test('portrait source photos cannot stretch the hero height',()=>{
 const photoCss=readFileSync(new URL('./cgma-home-redesign.css',import.meta.url),'utf8');
 assert.match(photoCss,/cgma-hero-people\{position:relative;height:clamp\(340px,34vw,490px\)/);
 assert.match(photoCss,/cgma-hero-people img\{position:absolute;inset:0;/);
 assert.match(photoCss,/object-fit:cover;object-position:center 48%/);
});

test('official merchants festival hero uses real event footage and source credit',()=>{
 assert.match(index,/cgma-festival-hero/);
 assert.match(index,/2024 청계면상인회 가을 골목축제/);
 assert.match(index,/i\.ytimg\.com\/vi\/aF9hOSdgXSA\/maxresdefault\.jpg/);
 assert.match(index,/href="https:\/\/www\.youtube\.com\/watch\?v=aF9hOSdgXSA"/);
 assert.doesNotMatch(index,/photo-1733563549086-ab04a49181a5/);
 assert.match(index,/fetchpriority="high"/);
 assert.match(index,/sizes="\(max-width: 900px\) 100vw, 50vw"/);
});

test('one permanent header tab set, legacy duplicate shortcuts hidden',()=>{const header=index.match(/<header class="header[^"]*">[\s\S]*?<\/header>/)[0];assert.equal((index.match(/class="cgma-header-tabs"/g)||[]).length,1);assert.match(header,/class="cgma-header-tabs"/);assert.doesNotMatch(index,/<nav class="cgma-section-tabs"/);assert.match(index,/class="cgma-home-quick" hidden data-legacy-hidden/);assert.match(index,/class="cgma-mobile-dock" hidden data-legacy-hidden/);assert.match(homeNav,/events:\['cgmaProgramsStrip'\]/);assert.match(homeNav,/section\.dataset\.expires/);});

test('media permission only after explicit meeting join; no eager Jitsi iframe',()=>{
 const meeting=readFileSync(new URL('./cgma-meeting-opt-in.js',import.meta.url),'utf8');
 assert.doesNotMatch(index,/<iframe[^>]*meet\.jit\.si/i);
 assert.match(index,/id="cgmaMeetingJoin"/);
 assert.match(index,/id="cgmaMeetingLeave"[^>]*hidden/);
 assert.match(meeting,/join\.addEventListener\('click'/);
 assert.match(meeting,/live\.hidden\|\|document\.body\.dataset\.homeView!=='live'/);
 assert.match(meeting,/frame\.remove\(\)/);
 assert.match(meeting,/window\.addEventListener\('pagehide',disconnect\)/);
 assert.doesNotMatch(meeting,/getUserMedia\s*\(/);
});
