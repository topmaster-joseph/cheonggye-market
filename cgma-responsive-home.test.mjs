import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8');
const html=read('index.html');
const css=read('cgma-modern-home.css');
const calendar=read('schedule-board.js');

test('the landing photo and live calendar share one desktop row',()=>{
 assert.match(html,/<section class="cgma-home-stage" data-home-only/);
 assert.ok(html.indexOf('class="hero cgma-hero cgma-photo-hero"') < html.indexOf('class="cgma-home-calendar"'));
 assert.ok(html.indexOf('class="cgma-home-calendar"') < html.indexOf('class="cgma-festival-alert"'));
 assert.match(css,/\.cgma-home-stage\{display:grid;grid-template-columns:/);
 assert.match(css,/@media\(max-width:960px\)\{/);
 assert.match(css,/\.cgma-home-stage\{grid-template-columns:minmax\(0,1fr\)/);
});

test('home preview and complete schedule are fed by the existing public API',()=>{
 assert.equal((html.match(/id="schedulePreview"/g)||[]).length,1);
 assert.equal((html.match(/id="cgmaHomeCalendar"/g)||[]).length,1);
 assert.match(calendar,/function renderHomeCalendar\(\)/);
 assert.match(calendar,/renderApp\(\);renderPreview\(\);renderHomeCalendar\(\);/);
 assert.match(calendar,/\/api\/schedule\?/);
 assert.match(calendar,/state\.items\.filter\(item=>covers\(item,date\)\)/);
 assert.match(calendar,/el\.setAttribute\('aria-label',dot\(date\)/);
 assert.doesNotMatch(calendar,/innerHTML\s*=/);
});

test('verified association social destinations open safely',()=>{
 assert.match(html,/https:\/\/www\.youtube\.com\/@cgma4989/);
 assert.match(html,/https:\/\/www\.youtube\.com\/@cgma4989\/live/);
 assert.match(html,/class="cgma-social-tile social-links" href="#live"/);
 assert.doesNotMatch(html,/lit\.link\/cgma/);
 assert.match(html,/class="cgma-social-home" id="cgma-social-home"/);
 assert.match(read("cgma-home-nav.js"),/live:\[\x27live\x27,\x27cgma-social-home\x27\]/);
 assert.match(read("cgma-home-nav.js"),/about:\[\x27about\x27\]/);
 assert.doesNotMatch(html,/instagram\.com\/cgma4989|facebook\.com\/cgma4989/);
 assert.match(html,/target="_blank" rel="noopener noreferrer"/);
});

test('Korean display fonts, keyboard navigation, mobile breakpoint and hidden state',()=>{
 assert.match(html,/family=Noto\+Sans\+KR/);
 assert.match(css,/font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic"/);
 assert.match(css,/\.cgma-home-stage\[hidden\]/);
 assert.match(css,/@media\(max-width:720px\)\{/);
 assert.match(css,/\.cgma-compact-day:focus-visible/);
 assert.match(html,/class="menu-btn" aria-expanded="false" aria-controls="nav"/);
});

test('About tabs preserve existing content and expose one panel at a time',()=>{
 const nav=read('cgma-home-nav.js');
 const tabs=[...html.matchAll(/id="tab-([^"]+)" href="#([^"]+)" role="tab" aria-controls="panel-([^"]+)"/g)];
 assert.equal(tabs.length,6);
 for(const [,id,href,controls] of tabs){
   assert.equal(id,href);assert.equal(id,controls);
   assert.ok(html.includes('id="panel-'+id+'" role="tabpanel" aria-labelledby="tab-'+id+'"'));
   assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 }
 assert.ok(html.includes('chairman-portrait.jpg'));
 assert.match(nav,/if\(group==='about'\)syncAboutTab\(target\)/);
 assert.match(nav,/panel\.hidden=panel!==selected/);
 assert.match(nav,/tab\.setAttribute\('aria-selected',String\(active\)\)/);
 assert.match(nav,/event\.key==='ArrowRight'/);
 assert.match(nav,/event\.key==='End'/);
 assert.match(read('cgma-about-tabs.css'),/\.cgma-about-panel\[hidden\]/);
});

test('shared header overflow starts at first menu and short pages keep footer at bottom',()=>{
 const compact=read('cgma-compact-ui.css');
 assert.match(compact,/\.cgma-header-tabs\{min-width:0;max-width:100%;justify-content:flex-start!important/);
 assert.match(compact,/@media\(max-width:899px\)/);
 assert.match(compact,/\.cgma-header-tabs>a\{flex-shrink:0;min-height:40px!important\}/);
 assert.match(compact,/min-height:100dvh/);
 assert.match(compact,/main#main\{flex:1 0 auto/);
 assert.match(compact,/footer\[data-ekodi-footer\]\{flex:none;margin-top:auto!important/);
 assert.match(read('site-shell.js'),/cur\.getBoundingClientRect\(\)\.left - bar\.getBoundingClientRect\(\)\.left/);
 assert.match(html,/name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/);
});

test('Five primary menu entries preserve the public service links (자료실은 마이페이지로, 2026-12-23 회장 지시) and native disclosure',()=>{
 const header=html.match(/<header class="header[^"]*">[\s\S]*?<\/header>/)[0];
 const primary=header.match(/<div class="cgma-header-tabs"[^>]*>[\s\S]*?<\/div>/)[0];
 const more=header.match(/<div class="cgma-more-menu"[^>]*>[\s\S]*?<\/div>/)[0];
 assert.equal((primary.match(/<a /g)||[]).length,4);
 assert.match(primary,/id="cgmaMoreToggle" aria-expanded="false" aria-controls="cgmaMoreMenu"/);
 assert.equal((more.match(/<a /g)||[]).length,3);
 assert.match(more,/id="cgmaMoreMenu"[^>]*hidden/);
 for(const name of ['about','market-map','schedule','news','events','live','member'])assert.ok(header.includes('data-home-section="'+name+'"'));
 assert.match(header,/data-cgma-home-tab aria-current="page" href="#top"/);
 const nav=read('cgma-home-nav.js');assert.match(nav,/moreMenu\.hidden=!open/);assert.match(nav,/event\.key==='Escape'/);assert.match(nav,/syncMoreActive\(group\)/);
 const compact=read('cgma-compact-ui.css');assert.match(compact,/repeat\(5,minmax\(0,1fr\)\)/);assert.match(compact,/\.cgma-more-menu\[hidden\]/);assert.match(compact,/\.cgma-compact-day\{aspect-ratio:auto;min-height:25px;height:25px/);assert.match(compact,/max-height:none;padding:8px!important/);
});
