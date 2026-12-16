// Read-only projection of the existing public program, assembly and education RPCs.
import {validDate,validTime} from './cgma-schedule.js';
const ROOT='https://renzehysxirjilvdxacv.supabase.co';
const KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const BASE='https://cgma.or.kr';
const text=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const time=v=>validTime(v)?v:'';
function link(v){
 if(typeof v!=='string'||!v)return '';
 try{const u=new URL(v,BASE);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}
}
const assemblyPath='/programs/assembly/2026/';
const eduPath='/programs/ai-marketing-2026/';
function pathOf(v){try{return new URL(v,BASE).pathname.replace(/\/?$/,'/')}catch{return ''}}
function item(source,id,title,category,startDate,endDate,extra={}){
 if(!validDate(startDate)||!validDate(endDate)||endDate<startDate||!text(title,120))return null;
 return {id:source+':'+id,source,title:text(title,120),category,startDate,endDate,startTime:'',endTime:'',place:'',description:'',link:'',...extra};
}
export function projectPublicSchedules(programs,assembly,education){
 const out=[];
 const p=assembly?.published;
 if(p&&typeof p==='object'&&validDate(p.date)){
   out.push(item('assembly','2026',p.title||'제3회 청계면상인회 정기총회','회의',p.date,p.date,{startTime:time(p.start),endTime:time(p.end),place:text(p.venue,120)+(p.venue&&p.venueConfirmed===false?' (예정)':''),description:text(p.theme,200),link:BASE+assemblyPath}));
 }
 for(const row of Array.isArray(programs)?programs:[]){
   if(!row||row.is_public===false||pathOf(row.apply_url)===assemblyPath)continue;
   const slug=text(row.slug,80);
   if(!/^[a-z0-9][a-z0-9-]{1,79}$/.test(slug))continue;
   const href=link(row.apply_url),title=text(row.title,120);
   if(slug==='ai-marketing-2026'||pathOf(row.apply_url)===eduPath){
     // Never mark every day of a multi-session course as a class.
     for(const s of Array.isArray(education?.sessions)?education.sessions:[]){
       if(!s||!Number.isInteger(Number(s.no))||Number(s.no)<1||Number(s.no)>8)continue;
       out.push(item('education',slug+'-'+Number(s.no),title+' '+Number(s.no)+'회','교육',s.date,s.date,{startTime:time(s.start),endTime:time(s.end),description:[text(s.title,120),text(s.detail,300)].filter(Boolean).join(' · '),link:href||BASE+eduPath}));
     }
     continue;
   }
   const category=({'교육':'교육','행사·축제':'행사','모집·신청':'모집','설문':'기타','공지':'기타'})[row.category]||'행사';
   const start=row.starts_on||row.ends_on,end=row.ends_on||row.starts_on;
   out.push(item('program',slug,title,category,start,end,{description:[text(row.period_label,100),text(row.summary,500)].filter(Boolean).join('\n'),link:href}));
 }
 return out.filter(Boolean);
}
export function mergeSchedules(local,projected){
 const normalized=v=>String(v||'').replace(/\s+/g,'').toLowerCase();
 // Keep the authoritative linked record if the same title/date or linked
 // event was manually copied into the calendar; preserve unrelated local rows.
 const remaining=local.filter(l=>l.status==='hidden'||!projected.some(p=>p.startDate===l.startDate&&p.endDate===l.endDate&&(normalized(p.title)===normalized(l.title)||(p.link&&l.link&&pathOf(p.link)===pathOf(l.link)&&new URL(p.link).origin===new URL(l.link).origin))));
 return [...remaining,...projected].sort((a,b)=>a.startDate.localeCompare(b.startDate)||a.startTime.localeCompare(b.startTime)||a.title.localeCompare(b.title,'ko'));
}
async function rpc(name){
 const r=await fetch(ROOT+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:KEY,authorization:'Bearer '+KEY,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(6500)});
 if(!r.ok)throw Error('public_source_unavailable');
 return r.json();
}
export async function readLinkedSchedules(){
 const r=await Promise.allSettled([rpc('cgma_programs_public'),rpc('cgma_assembly_2026_read'),rpc('cgma_ai_edu_2026_public_stats')]);
 const value=i=>r[i].status==='fulfilled'?r[i].value:null;
 return {items:projectPublicSchedules(value(0),value(1),value(2)),partial:r.some(x=>x.status!=='fulfilled')||!Array.isArray(value(0))||!value(1)||!Array.isArray(value(2)?.sessions)};
}
