const homeGroups={
  'market-map':['market-map','registered-market'],
  news:['news'],
  about:['about'],
  schedule:['schedule'],
  events:['cgmaProgramsStrip'],
  live:['live','cgma-social-home'],
  // 2026-12-23 회장 지시: 홈페이지는 회원가입하지 않은 일반인용 — 회원 로그인·회원 안내 구획은 마이페이지(회원 안내 탭)로 옮겼다.
  member:['join','join-form']
};
const homeRoot={
  'market-map':'market-map',news:'news',about:'about',schedule:'schedule',events:'cgmaProgramsStrip',live:'live',member:'join'
};
const managedIds=[...new Set(Object.values(homeGroups).flat())];
const serviceLinks=[...document.querySelectorAll('[data-home-section]')];
const homeTab=document.querySelector('[data-cgma-home-tab]');
const ticker=document.querySelector('.ticker');
const homeOnlySections=[...document.querySelectorAll('[data-home-only]')];

const moreToggle=document.getElementById('cgmaMoreToggle');
const moreMenu=document.getElementById('cgmaMoreMenu');
function placeMoreMenu(){
  if(!moreMenu||moreMenu.hidden||!moreToggle)return;
  const header=moreToggle.closest('header');
  if(!header)return;
  const rect=header.getBoundingClientRect(),trigger=moreToggle.getBoundingClientRect();
  const width=moreMenu.getBoundingClientRect().width;
  moreMenu.style.left=Math.max(8,Math.min(trigger.right-rect.left-width,rect.width-width-8))+'px';
  moreMenu.style.right='auto';
  moreMenu.style.top=(trigger.bottom-rect.top+4)+'px';
}
window.addEventListener('resize',placeMoreMenu);
function setMoreOpen(open){
  if(!moreToggle||!moreMenu)return;
  moreMenu.hidden=!open;
  moreToggle.setAttribute('aria-expanded',String(open));
  if(open)placeMoreMenu();
}
function syncMoreActive(group){
  const active=Boolean(moreMenu&&[...moreMenu.querySelectorAll('[data-home-section]')].some(link=>link.dataset.homeSection===group));
  moreToggle?.classList.toggle('active',active);
}
moreToggle?.addEventListener('click',()=>setMoreOpen(moreMenu.hidden));
document.addEventListener('click',event=>{
  if(!event.target.closest('#cgmaMoreMenu,#cgmaMoreToggle'))setMoreOpen(false);
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&moreMenu&&!moreMenu.hidden){setMoreOpen(false);moreToggle?.focus();}
});

function groupForTarget(target){
  if(!target)return null;
  for(const [group,ids] of Object.entries(homeGroups)){
    if(ids.some(id=>document.getElementById(id)?.contains(target)))return group;
  }
  return null;
}

// 예전 주소(#login·#member-notice)는 가입 안내(#join)로 연다.
const HASH_ALIASES={login:'join','member-notice':'join'};
function hashTargetId(rawHash=location.hash){
  try{const id=decodeURIComponent(String(rawHash||'').replace(/^#/,''));return HASH_ALIASES[id]||id;}
  catch{return '';}
}

function setCollapsed(){
  managedIds.forEach(id=>{const section=document.getElementById(id);if(section)section.hidden=true;});
  if(ticker)ticker.hidden=true;
  homeOnlySections.forEach(section=>{section.hidden=section.hasAttribute('data-legacy-hidden')||Boolean(section.dataset.expires&&section.dataset.expires<new Date(Date.now()+9*3600e3).toISOString().slice(0,10));});
  homeTab?.setAttribute('aria-current','page');
  serviceLinks.forEach(link=>{
    link.classList.remove('active');
    link.removeAttribute('aria-current');
  });
  document.body.removeAttribute('data-home-view');
  setMoreOpen(false);
  syncMoreActive(null);
}

// The About sub-tabs use the existing hash/history router, not a second router.
function syncAboutTab(target){
  const about=document.getElementById('about');
  if(!about)return;
  const tabs=[...about.querySelectorAll('.cgma-about-tabs [role="tab"]')];
  const panels=[...about.querySelectorAll('[data-about-panel]')];
  const selected=panels.find(panel=>target&&panel.contains(target))||panels[0];
  if(!selected)return;
  panels.forEach(panel=>{panel.hidden=panel!==selected;});
  tabs.forEach(tab=>{
    const active=tab.getAttribute('aria-controls')===selected.id;
    tab.setAttribute('aria-selected',String(active));
    tab.tabIndex=active?0:-1;
  });
}

document.getElementById('about')?.querySelector('.cgma-about-tabs')?.addEventListener('keydown',event=>{
  const tabs=[...event.currentTarget.querySelectorAll('[role="tab"]')];
  const index=tabs.indexOf(event.target);
  if(index<0)return;
  let next;
  if(event.key==='ArrowRight')next=(index+1)%tabs.length;
  else if(event.key==='ArrowLeft')next=(index-1+tabs.length)%tabs.length;
  else if(event.key==='Home')next=0;
  else if(event.key==='End')next=tabs.length-1;
  else return;
  event.preventDefault();
  tabs[next].focus();
  tabs[next].click();
});

function activateHomeGroup(group,target,{scroll=true,history=true}={}){
  if(!homeGroups[group])return false;
  setCollapsed();
  homeOnlySections.forEach(section=>{section.hidden=true;});
  homeGroups[group].forEach(id=>{const section=document.getElementById(id);if(section)section.hidden=false;});
  serviceLinks.forEach(link=>{
    const active=link.dataset.homeSection===group;
    link.classList.toggle('active',active);
    if(active)link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
  homeTab?.removeAttribute('aria-current');
  document.body.dataset.homeView=group;
  syncMoreActive(group);
  if(group==='about')syncAboutTab(target);
  const destination=target||document.getElementById(homeRoot[group]);
  if(history&&destination){
    const nextHash=`#${destination.id}`;
    if(location.hash!==nextHash)window.history.pushState({homeGroup:group},'',nextHash);
  }
  requestAnimationFrame(()=>{
    window.dispatchEvent(new Event('resize'));
    if(scroll&&destination)destination.scrollIntoView({behavior:'smooth',block:'start'});
  });
  return true;
}

function openFromHash({scroll=false}={}){
  const id=hashTargetId();
  // A notice address (/notices/<id>) has no hash: show the notice, not the collapsed home view.
  if(!id&&/\/notices\/\d+\/?$/.test(location.pathname))return activateHomeGroup('news',null,{scroll,history:false});
  if(!id||id==='top'){setCollapsed();return false;}
  const target=document.getElementById(id);
  const group=groupForTarget(target);
  return group?activateHomeGroup(group,target,{scroll,history:false}):false;
}

syncAboutTab(document.getElementById(hashTargetId()));
setCollapsed();
openFromHash({scroll:false});

function goHome(){
  setCollapsed();
  if(location.hash)window.history.pushState({},'',location.pathname+location.search);
  window.scrollTo({top:0,behavior:'instant'});
}

// The shared header rewrites the logo to this page's absolute home URL; treat any
// link back to this same page (no fragment) as "return to the home view".
function isSamePageHome(link){
  if(link.target&&link.target!=='_self')return false;
  try{
    const url=new URL(link.href,location.href);
    return url.origin===location.origin&&url.pathname===location.pathname&&!url.hash&&url.search===location.search;
  }catch{return false;}
}

document.addEventListener('click',event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const homeLink=event.target.closest('a[href]');
  // cgma-i18n.js may already have handled the logo (scroll + URL), so this runs
  // even when the click was prevented; restoring the home view is idempotent.
  if(homeLink&&!homeLink.getAttribute('href').startsWith('#')&&isSamePageHome(homeLink)){
    event.preventDefault();
    goHome();
    return;
  }
  if(event.defaultPrevented)return;
  const link=event.target.closest('a[href^="#"]');
  if(!link)return;
  const id=hashTargetId(link.getAttribute('href'));
  if(id==='top'){
    event.preventDefault();
    goHome();
    return;
  }
  const target=document.getElementById(id);
  const group=link.dataset.homeSection||groupForTarget(target);
  if(!group)return;
  event.preventDefault();
  activateHomeGroup(group,target,{scroll:!link.closest('.cgma-header-tabs, .cgma-about-tabs, .cgma-more-menu'),history:true});
  if(link.closest('.cgma-header-tabs, .cgma-more-menu'))window.scrollTo({top:0,behavior:'instant'});
});

window.addEventListener('popstate',()=>{
  if(!openFromHash({scroll:true})){
    setCollapsed();
    document.getElementById('top')?.scrollIntoView({behavior:'smooth',block:'start'});
  }
});

// Other modules may change the hash without dispatching a click or a popstate event.
window.addEventListener('hashchange',()=>{
  if(!openFromHash({scroll:true}))setCollapsed();
});
