const homeGroups={
  'market-map':['market-map','registered-market'],
  resources:['resources'],
  news:['news'],
  about:['about','cgma-story'],
  schedule:['schedule'],
  events:['cgmaProgramsStrip'],
  live:['live','cgma-social-home'],
  member:['login','member-notice','join','join-form']
};
const homeRoot={
  'market-map':'market-map',resources:'resources',news:'news',about:'about',schedule:'schedule',events:'cgmaProgramsStrip',live:'live',member:'login'
};
const managedIds=[...new Set(Object.values(homeGroups).flat())];
const serviceLinks=[...document.querySelectorAll('[data-home-section]')];
const homeTab=document.querySelector('[data-cgma-home-tab]');
const ticker=document.querySelector('.ticker');
const homeOnlySections=[...document.querySelectorAll('[data-home-only]')];

function groupForTarget(target){
  if(!target)return null;
  for(const [group,ids] of Object.entries(homeGroups)){
    if(ids.some(id=>document.getElementById(id)?.contains(target)))return group;
  }
  return null;
}

function hashTargetId(rawHash=location.hash){
  try{return decodeURIComponent(String(rawHash||'').replace(/^#/,''));}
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
}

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
  if(!id||id==='top'){setCollapsed();return false;}
  const target=document.getElementById(id);
  const group=groupForTarget(target);
  return group?activateHomeGroup(group,target,{scroll,history:false}):false;
}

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
  activateHomeGroup(group,target,{scroll:!link.closest('.cgma-header-tabs'),history:true});
  if(link.closest('.cgma-header-tabs'))window.scrollTo({top:0,behavior:'instant'});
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
