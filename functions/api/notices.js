import { cgmaAdmin } from '../_shared/cgma-admin.js';

const clean=(value,max)=>String(value??'').trim().slice(0,max);
// Editor accounts are kept for audit but never shown publicly.
const publicAuthor=value=>{const text=String(value??'').trim();return !text||text.includes('@')?'청계면상인회':text.slice(0,40)};
const reply=(body,status=200,cache='no-store')=>Response.json(body,{status,headers:{'Cache-Control':cache}});
const input=body=>({
  title:clean(body?.title,120),
  content:clean(body?.content,4000),
  category:clean(body?.category,20)||'공지',
  pinned:body?.pinned?1:0
});


// One-time notices published from repository releases. Each key is inserted once and remembered in
// cgma_notice_seeds, so an administrator can later edit or delete the notice without it coming back.
export const NOTICE_SEEDS=Object.freeze([{
  key:'dorim-storefront-2026-complete',
  title:'목대 후문 상점간판·입면개선 사업이 마무리되었습니다',
  category:'공지',
  pinned:1,
  content:[
    '국립목포대학교가 추진한 「도림캠퍼스 후문 상점간판 및 입면개선 사업」이 마무리되어 12월 15일 최종보고회를 가졌습니다.',
    '',
    '· 대상: 공개모집으로 선정된 목대 후문 14개 점포',
    '· 기간: 2026년 8월 설명회 ~ 11월 제작·설치, 12월 준공 확인',
    '· 디자인 콘셉트: 「청계에서 펼쳐지는, 청춘 설계」 — 청춘·도전·대학로',
    '',
    '점포별 시공 전·후 모습은 아래 주소에서 볼 수 있습니다.',
    'https://cgma.or.kr/projects/dorim-storefront-2026/',
    '',
    '상인회 정회원은 마이페이지 「자료실」에서 보고서 전체를 볼 수 있습니다. 설명회·실측·시안 협의에 함께해 주신 상인 여러분께 감사드립니다.'
  ].join('\n')
},{
  key:'shorts-contest-2026-winners',
  title:'목포대 후문상권 쇼츠영상공모전 입상작을 소개합니다',
  category:'공지',
  pinned:0,
  content:[
    '2026년 10~11월, 목포대 문화콘텐츠학과 학생들이 청계의 가게와 사람들을 영상에 담았습니다. 입상작을 홈페이지에서 소개합니다.',
    '',
    '· 대상: 「새로고침」 목포대 문화콘텐츠학과 학생',
    '· 최우수상: 「후문의 문을 여는 사람들」 김윤진 / 「당신의 취향을 찾을지도」 김영은 외',
    '· 우수상: 「집은 아니어도 집밥은 있으니까」 공의권 외 / 「커피에 빠지다」 김현인 외 / 「증기와 정이 피어나는 곳」 정승원',
    '',
    '영상 보기',
    'https://cgma.or.kr/programs/shorts-2026/',
    '',
    '정성껏 만들어 준 학생들과 촬영에 함께해 주신 상인 여러분께 감사드립니다.'
  ].join('\n')
},{
  key:'cheonggye-connect-open-2026',
  title:'청계 소식을 한곳에서 보는 「청계잇다」를 열었습니다',
  category:'공지',
  pinned:1,
  content:[
    '상인회 홈페이지에 있던 지원사업, 교육, 행사, 목포대 소식을 「청계잇다」로 옮겼습니다. 앞으로 상인회 홈페이지에는 상인회 공지만 올립니다.',
    '',
    '· 볼 수 있는 것: 지원·자금, 교육·판로, 행사·축제, 대학, 무안·행정, 일자리, 상가·맛집, 안전·환경 소식',
    '· 등록: 누구나 소식이나 우리 가게 홈페이지·SNS를 등록할 수 있습니다.',
    '· 공개: 분류, 내용, 출처를 검토한 뒤 공개합니다.',
    '',
    '청계잇다 바로 가기',
    'https://ekodi.kr/cgconnect'
  ].join('\n')
},{
  key:'cheonggye-pass-open-2026',
  title:'우리 상권 할인쿠폰 「청계패스」 참여 매장을 모집합니다',
  category:'공지',
  pinned:1,
  content:[
    '「청계패스」는 손님이 휴대폰으로 고른 할인쿠폰을 우리 매장에서 쓰는 서비스입니다. 쿠폰은 참여 매장이 준비되는 대로 공개합니다.',
    '',
    '· 참여 대상: 상인회 회원 매장',
    '· 참여 방법: 아래 주소에서 로그인하고 내 매장을 연결합니다.',
    '· 결제와 환불: 지금처럼 매장에서 직접 합니다. 청계패스는 돈을 맡지 않습니다.',
    '· 할인 비용: 매장이 직접 부담하거나, 상인회·기관이 부담하는 지원사업에 참여할 수 있습니다.',
    '',
    '내 매장 연결하기',
    'https://ekodi.kr/cgma/my/sales',
    '',
    '청계패스 안내',
    'https://ekodi.kr/cgpass'
  ].join('\n')
}]);
// Temporarily hidden from the public list (chair's request, 2026-12-29). The rows stay in the store;
// remove a key here to show that notice again.
export const HIDDEN_NOTICE_KEYS=Object.freeze(['cheonggye-pass-open-2026','cheonggye-connect-open-2026']);
// One-time pin of an already published seed. Recorded once, so an administrator can unpin it later.
export const NOTICE_PIN_KEYS=Object.freeze(['shorts-contest-2026-winners']);
async function applyNoticePins(db){
  for(const key of NOTICE_PIN_KEYS){
    const mark=key+':pin-20261229';
    if(await db.prepare('SELECT key FROM cgma_notice_seeds WHERE key=?').bind(mark).first())continue;
    await db.prepare('UPDATE notices SET pinned=1 WHERE id=(SELECT notice_id FROM cgma_notice_seeds WHERE key=?)').bind(key).run();
    await db.prepare('INSERT OR IGNORE INTO cgma_notice_seeds(key) VALUES(?)').bind(mark).run();
  }
}
// One-time wording change of the published shorts notice (grand prize added). Only the original phrases
// are replaced, so text an administrator has rewritten stays as it is.
async function applyShortsGrandPrize(db){
  const mark='shorts-contest-2026-winners:grand-20261229';
  if(await db.prepare('SELECT key FROM cgma_notice_seeds WHERE key=?').bind(mark).first())return;
  const {title}=NOTICE_SEEDS.find(seed=>seed.key==='shorts-contest-2026-winners');
  await db.prepare('UPDATE notices SET content=replace(replace(replace(content,?,?),?,?),?,?) WHERE title=? AND content NOT LIKE ?').bind(
    '입상작 5편을 홈페이지에서 보실 수 있습니다.','입상작을 홈페이지에서 소개합니다.',
    '· 최우수상: 「후문의','· 대상: 「새로고침」 목포대 문화콘텐츠학과 학생\n· 최우수상: 「후문의',
    '대상 작품은 준비되는 대로 추가합니다. ','',title,'%· 대상:%').run();
  await db.prepare('INSERT OR IGNORE INTO cgma_notice_seeds(key) VALUES(?)').bind(mark).run();
}
// A failed lookup must not take the whole board down.
async function hiddenNoticeIds(db){
  if(!HIDDEN_NOTICE_KEYS.length)return new Set();
  try{
    const rows=await db.prepare('SELECT notice_id FROM cgma_notice_seeds WHERE key IN ('+HIDDEN_NOTICE_KEYS.map(()=>'?').join(',')+')').bind(...HIDDEN_NOTICE_KEYS).all();
    return new Set((rows.results||[]).map(row=>Number(row.notice_id)).filter(Boolean));
  }catch(error){console.warn('CGMA hidden notice lookup failed',error?.message||error);return new Set()}
}
// The seed record can lack its notice id when a request ended between the two writes, so the
// published title identifies the notice as well.
const hiddenTitles=new Set(NOTICE_SEEDS.filter(seed=>HIDDEN_NOTICE_KEYS.includes(seed.key)).map(seed=>seed.title));
const pinnedDbs=new WeakSet();
const seededDbs=new WeakSet();
export async function applyNoticeSeeds(db,seeds=NOTICE_SEEDS){
  if(seededDbs.has(db)||!seeds.length)return;
  await db.prepare('CREATE TABLE IF NOT EXISTS cgma_notice_seeds(key TEXT PRIMARY KEY, notice_id INTEGER, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)').run();
  for(const seed of seeds){
    const done=await db.prepare('SELECT key FROM cgma_notice_seeds WHERE key=?').bind(seed.key).first();
    if(done)continue;
    // Claim the key first: a concurrent request that loses the claim inserts nothing.
    const claim=await db.prepare('INSERT OR IGNORE INTO cgma_notice_seeds(key) VALUES(?)').bind(seed.key).run();
    if(Number(claim?.meta?.changes||0)<1)continue;
    const row=await db.prepare('INSERT INTO notices(title,content,category,author,pinned) VALUES(?,?,?,?,?)').bind(seed.title,seed.content,seed.category,'청계면상인회',seed.pinned?1:0).run();
    await db.prepare('UPDATE cgma_notice_seeds SET notice_id=? WHERE key=?').bind(row?.meta?.last_row_id??null,seed.key).run();
  }
  seededDbs.add(db);
}

export async function onRequestGet({env}){
  const db=env.cheonggye_market_notices;
  if(!db)return reply({items:[],degraded:true,reason:'notice_store_unavailable'},503);
  try{
    try{await applyNoticeSeeds(db);if(!pinnedDbs.has(db)){await applyNoticePins(db);await applyShortsGrandPrize(db);pinnedDbs.add(db)}}catch(error){console.warn('CGMA notice seed skipped',error?.message||error)}
    const result=await db.prepare('SELECT id,title,content,category,author,pinned,created_at,updated_at FROM notices ORDER BY pinned DESC, created_at DESC LIMIT 80').all();
    const hidden=await hiddenNoticeIds(db);
    return reply({items:(result.results||[]).filter(item=>!hidden.has(Number(item.id))&&!hiddenTitles.has(item.title)).map(item=>({...item,author:publicAuthor(item.author)}))},200,'public, max-age=15, s-maxage=30');
  }catch(error){console.warn('CGMA notices load failed',error?.message||error);return reply({items:[],degraded:true,reason:'notice_load_failed'},503)}
}

// Title and opening text of one public notice, for the link preview of /notices/<id>.
export async function noticePreview(db,id){
  if(!db||!Number.isSafeInteger(id)||id<1)return null;
  try{
    const item=await db.prepare('SELECT id,title,content FROM notices WHERE id=?').bind(id).first();
    if(!item||hiddenTitles.has(item.title)||(await hiddenNoticeIds(db)).has(id))return null;
    const text=String(item.content||'').replace(/\s+/g,' ').trim();
    return {title:String(item.title),description:text.length>110?text.slice(0,110)+'…':text};
  }catch(error){console.warn('CGMA notice preview skipped',error?.message||error);return null}
}

export async function onRequestPost({request,env}){
  const admin=await cgmaAdmin(request);if(!admin.allowed)return reply({error:admin.reason},admin.status);
  const db=env.cheonggye_market_notices;if(!db)return reply({error:'notice_store_unavailable'},503);
  const value=input(await request.json());if(!value.title||!value.content)return reply({error:'required'},400);
  const result=await db.prepare('INSERT INTO notices(title,content,category,author,pinned) VALUES(?,?,?,?,?)')
    .bind(value.title,value.content,value.category,admin.user?.email||'청계면상인회',value.pinned).run();
  return reply({ok:true,id:result.meta.last_row_id},201);
}
export async function onRequestPut({request,env}){
  const admin=await cgmaAdmin(request);if(!admin.allowed)return reply({error:admin.reason},admin.status);
  const db=env.cheonggye_market_notices;if(!db)return reply({error:'notice_store_unavailable'},503);
  const body=await request.json(),id=Number(body?.id),value=input(body);
  if(!id||!value.title||!value.content)return reply({error:'required'},400);
  const result=await db.prepare('UPDATE notices SET title=?,content=?,category=?,pinned=?,author=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .bind(value.title,value.content,value.category,value.pinned,admin.user?.email||'청계면상인회',id).run();
  if(Number(result?.meta?.changes||0)<1)return reply({error:'not_found',id},404);
  return reply({ok:true,id});
}

export async function onRequestDelete({request,env}){
  const admin=await cgmaAdmin(request);if(!admin.allowed)return reply({error:admin.reason},admin.status);
  const db=env.cheonggye_market_notices;if(!db)return reply({error:'notice_store_unavailable'},503);
  const id=Number(new URL(request.url).searchParams.get('id'));if(!id)return reply({error:'id'},400);
  const result=await db.prepare('DELETE FROM notices WHERE id=?').bind(id).run();
  if(Number(result?.meta?.changes||0)<1)return reply({error:'not_found',id},404);
  return reply({ok:true,id});
}
