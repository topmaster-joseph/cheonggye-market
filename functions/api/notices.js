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
    '2026년 10~11월, 목포대 문화콘텐츠학과 학생들이 청계의 가게와 사람들을 영상에 담았습니다. 입상작 5편을 홈페이지에서 보실 수 있습니다.',
    '',
    '· 최우수상: 「후문의 문을 여는 사람들」 김윤진 / 「당신의 취향을 찾을지도」 김영은 외',
    '· 우수상: 「집은 아니어도 집밥은 있으니까」 공의권 외 / 「커피에 빠지다」 김현인 외 / 「증기와 정이 피어나는 곳」 정승원',
    '',
    '영상 보기',
    'https://cgma.or.kr/programs/shorts-2026/',
    '',
    '대상 작품은 준비되는 대로 추가합니다. 정성껏 만들어 준 학생들과 촬영에 함께해 주신 상인 여러분께 감사드립니다.'
  ].join('\n')
}]);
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
    try{await applyNoticeSeeds(db)}catch(error){console.warn('CGMA notice seed skipped',error?.message||error)}
    const result=await db.prepare('SELECT id,title,content,category,author,pinned,created_at,updated_at FROM notices ORDER BY pinned DESC, created_at DESC LIMIT 80').all();
    return reply({items:(result.results||[]).map(item=>({...item,author:publicAuthor(item.author)}))},200,'public, max-age=15, s-maxage=30');
  }catch(error){console.warn('CGMA notices load failed',error?.message||error);return reply({items:[],degraded:true,reason:'notice_load_failed'},503)}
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
