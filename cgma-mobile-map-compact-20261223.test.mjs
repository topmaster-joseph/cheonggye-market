import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');

// 2026-12-23 회장 요청: 휴대폰 상권지도를 촘촘하게, 아래 상가명단이 첫 화면에 3줄쯤 보이게.
// "지도는 제대로 표시하든지 없애든지" — 좁은 상자로 줄어들던 지도를 가로로 꽉 채워 제대로 보이게 한다.
const css=read('./cgma-compact-ui.css');
const mobile=css.slice(css.indexOf('2026-12-23 회장 요청: 휴대폰 상권지도'));

test('mobile map fills the width instead of collapsing into a small box',()=>{
  assert.ok(mobile.length>0,'mobile map block exists');
  assert.match(mobile,/@media\(max-width:720px\)\{/);
  assert.match(mobile,/#market-map \.map-layout\{display:block!important;min-height:0!important\}/);
  assert.match(mobile,/#market-map \.map-center\{position:relative;display:block!important;width:100%!important/);
  assert.match(mobile,/#market-map #marketMap\{display:block;width:100%!important;height:min\(52vw,210px\)!important;min-height:0!important;aspect-ratio:auto!important/);
  // 태블릿 폭(721~860)은 상세 칸이 숨겨져 지도 옆이 비던 것도 함께 막는다.
  assert.match(mobile,/@media\(min-width:721px\) and \(max-width:860px\)\{[\s\S]*#marketMap\{width:100%!important;height:min\(48vw,380px\)!important/);
});

test('mobile top area is one or two short rows so the store list shows on the first screen',()=>{
  assert.match(mobile,/\.map-title-copy h2\{margin:0!important;font-size:0!important/);
  assert.match(mobile,/\.map-title-copy h2 em\{font-size:17px/);
  assert.match(mobile,/\.market-map-summary\{display:flex!important/);
  assert.match(mobile,/\.market-map-summary \.summary-area\{display:none!important\}/);
  assert.match(mobile,/\.category-filters\{order:3;width:100%!important/);
  assert.match(mobile,/#benefitOnlyToggle\{order:2;/);
  assert.match(mobile,/\.map-legend-row\{position:absolute;/);
  assert.match(mobile,/\.store-index-tabs button\{min-height:28px!important/);
  assert.match(mobile,/\.leaflet-control-attribution\{font-size:9px/,'map credit stays visible, just smaller');
});

test('signed-in header buttons stay inside the phone width',()=>{
  assert.match(mobile,/\.cgma-header-tools\{flex-wrap:nowrap!important;overflow-x:auto/);
  assert.match(mobile,/\.cgma-user-link\{max-width:7\.5em\}/);
  assert.match(mobile,/header\.cgma-shared-header:has\(\.cgma-user-link\) \.brand b\{display:none\}/);
});

test('map re-measures itself when the 상권지도 tab opens and frames every shop',()=>{
  const js=read('./script.js');
  assert.match(js,/let activeShopIndex=null,mapFocusIndex=null;/);
  assert.match(js,/activeShopIndex=index;if\(pan\)mapFocusIndex=index;/,'auto-selected first shop does not count as a focus');
  assert.match(js,/new ResizeObserver\(entries=>\{[\s\S]*?marketLeafletMap\.invalidateSize\(\{pan:false\}\)/);
  assert.match(js,/if\(box\.width<2\|\|box\.height<2\)\{mapWasHidden=true;return\}/);
  assert.match(js,/marketLeafletMap\.fitBounds\(L\.latLngBounds\(pts\),\{paddingTopLeft:\[20,40\],paddingBottomRight:\[20,28\],maxZoom:MARKET_DEFAULT_ZOOM,animate:false\}\)/);
  assert.match(js,/\.observe\(marketMapElement\);/);
});

test('every user page loads the new stylesheet version and home loads the new map script',()=>{
  for(const p of ['./index.html','./member/index.html','./resource/index.html','./programs/index.html'])
    assert.match(read(p),/cgma-compact-ui\.css\?v=20261223-mobile-map/,p);
  assert.match(read('./index.html'),/script\.js\?v=20261223-map-fit/);
});
