/* No meeting provider iframe, permission call or media stream until an explicit join gesture. */
(()=>{
'use strict';
const live=document.getElementById('live'),mount=document.getElementById('cgmaMeetingMount'),join=document.getElementById('cgmaMeetingJoin'),leave=document.getElementById('cgmaMeetingLeave');
if(!live||!mount||!join||!leave)return;
const idle=join.closest('.cgma-meeting-idle');
let frame=null;
function disconnect(){
  if(frame){frame.remove();frame=null;}
  idle.hidden=false;leave.hidden=true;
}
join.addEventListener('click',()=>{
  if(live.hidden||document.body.dataset.homeView!=='live'||frame)return;
  const next=document.createElement('iframe');
  next.title='청계면상인회 Jitsi 온라인 회의실';
  next.dataset.ekodiMeetingProvider='jitsi';next.dataset.ekodiRoom='CheonggyeMerchantsAssociation4989';
  next.allow='camera; microphone; fullscreen; display-capture; autoplay';
  next.src='https://meet.jit.si/CheonggyeMerchantsAssociation4989#config.prejoinConfig.enabled=true&config.defaultLanguage=ko&config.startWithAudioMuted=true&config.startWithVideoMuted=true';
  idle.hidden=true;leave.hidden=false;frame=next;mount.append(next);
});
leave.addEventListener('click',()=>{disconnect();join.focus();});
new MutationObserver(()=>{if(live.hidden||document.body.dataset.homeView!=='live')disconnect();}).observe(document.body,{attributes:true,attributeFilter:['data-home-view']});
new MutationObserver(()=>{if(live.hidden)disconnect();}).observe(live,{attributes:true,attributeFilter:['hidden']});
window.addEventListener('pagehide',disconnect);
})();
