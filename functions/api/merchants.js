import { cgmaAdmin } from '../_shared/cgma-admin.js';
import { merchantDefaults } from '../_shared/cgma-merchant-defaults.js';
import { registryStores,registryStores20261230 } from '../_shared/cgma-registry-stores.js';
import { loadMembership,effectiveMembership,unmatchedStores,kstDate } from '../_shared/cgma-membership-sync.js';

const clean=(value,max)=>String(value??'').trim().slice(0,max);
const reply=(body,status=200,cache='no-store')=>Response.json(body,{status,headers:{'Cache-Control':cache}});
const membershipValues=new Set(['regular','associate','none']);
const categoryValues=new Set(['food','cafe','life','culture']);
const MEMBERSHIP_RECONCILIATION='20260912-regular-54-v1';
const BHC_DEFAULT={id:'cgma-085',name:'BHC치킨',category:'food',industry:'치킨',address:'청계면 상권',phone:'',membership:'regular',visible:1,sort_order:505,source:'legacy-map'};
// 2026-12-28 회장 확인: 자담치킨 폐업(함께 적혀 있던 피자마루는 영업 중), BBQ 무안청계점 추가. 한 번만 적용한다.
const CLOSED_STORES_20261228='20261228-jadam-closed-bbqcg-added-v1';
const BBQCG_DEFAULT={id:'cgma-bbqcg',name:'BBQ 무안청계점',category:'food',industry:'치킨',address:'승달산길 37-1',phone:'061-453-8295',membership:'none',visible:1,sort_order:511,source:'legacy-map'};
// 2026-12-28 회장 요청: 더 에이치 세무회계(정회원) 추가. 전화번호는 본인 공개 동의 전이라 비워 둔다.
const THEH_TAX_20261228='20261228-theh-tax-added-v1';
const THEH_TAX_DEFAULT={id:'cgma-thehtax',name:'더 에이치 세무회계',category:'life',industry:'세무·회계',address:'승달산길 35',phone:'',membership:'regular',visible:1,sort_order:512,source:'legacy-map'};
// 2026-12-29 회장 지시: 내용이 빈 「신규 점포」 줄 삭제, 회비를 낸 정회원 세븐(도림리 480-2) 추가. 한 번만 적용한다.
const SEVEN_BACKGATE_20261229='20261229-seven-backgate-added-blank-removed-v1';
const SEVEN_BACKGATE_DEFAULT={id:'cgma-seven-backgate',name:'세븐일레븐 무안목대후문점',category:'life',industry:'편의점',address:'도림리 480-2',phone:'',membership:'regular',visible:1,sort_order:513,source:'legacy-map'};
// 2026-12-29 회장 승인: 회원 3단계(정회원·준회원=가입한 적 있음·비회원=가입한 적 없음). 폐업한 BBQ치킨은 숨기고, 영업이 확인된 나머지 상가를 올린다. 한 번만 적용한다.
const THREE_TIER_20261229='20261229-member-three-tier-v1';
const NEVER_JOINED=['cgma-054','cgma-057','cgma-059','cgma-060','cgma-063','cgma-064','cgma-065','cgma-066','cgma-067','cgma-069','cgma-070','cgma-074','cgma-075','cgma-076','cgma-077','cgma-078','cgma-080','cgma-082','cgma-083','cgma-084'];
const publicRow=row=>({
  id:row.id,name:row.name,category:row.category,industry:row.industry,address:row.address,
  phone:row.phone||'',membership:row.membership,sort_order:Number(row.sort_order||0),...(row.map_membership?{map_membership:row.map_membership}:{})
});
const adminRow=row=>({
  ...publicRow(row),visible:Number(row.visible)!==0?1:0,source:row.source||'',
  updated_by:row.updated_by||'',created_at:row.created_at||'',updated_at:row.updated_at||''
});

async function ensure(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS cgma_merchants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'life',
    industry TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    membership TEXT NOT NULL DEFAULT 'associate',
    member_origin TEXT NOT NULL DEFAULT 'unknown',
    visible INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 100,
    source TEXT NOT NULL DEFAULT 'admin',
    updated_by TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
  const columns=await db.prepare('PRAGMA table_info(cgma_merchants)').all();
  if(!(columns.results||[]).some(column=>column.name==='member_origin')){
    await db.prepare("ALTER TABLE cgma_merchants ADD COLUMN member_origin TEXT NOT NULL DEFAULT 'unknown'").run();
  }
  await db.prepare(`CREATE TABLE IF NOT EXISTS cgma_data_migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
}
async function seed(db){
  const count=await db.prepare("SELECT COUNT(*) AS count FROM cgma_merchants WHERE source='legacy-map'").first();
  if(Number(count?.count||0)>=merchantDefaults.length)return;
  for(const row of merchantDefaults){
    await db.prepare('INSERT OR IGNORE INTO cgma_merchants(id,name,category,industry,address,phone,membership,visible,sort_order,source) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .bind(row.id,row.name,row.category,row.industry,row.address,row.phone||'',row.membership,Number(row.visible)!==0?1:0,row.sort_order,'legacy-map').run();
  }
}
async function reconcileOfficialMembership(db){
  const applied=await db.prepare('SELECT id FROM cgma_data_migrations WHERE id=?').bind(MEMBERSHIP_RECONCILIATION).first();
  if(applied)return;
  await db.prepare("UPDATE cgma_merchants SET membership='regular',updated_at=CURRENT_TIMESTAMP WHERE name IN ('목대부리또','맘스터치 목포대점') AND membership<>'regular'").run();
  await db.prepare('INSERT OR IGNORE INTO cgma_merchants(id,name,category,industry,address,phone,membership,visible,sort_order,source) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind(BHC_DEFAULT.id,BHC_DEFAULT.name,BHC_DEFAULT.category,BHC_DEFAULT.industry,BHC_DEFAULT.address,BHC_DEFAULT.phone,BHC_DEFAULT.membership,BHC_DEFAULT.visible,BHC_DEFAULT.sort_order,BHC_DEFAULT.source).run();
  await db.prepare('INSERT OR IGNORE INTO cgma_data_migrations(id) VALUES(?)').bind(MEMBERSHIP_RECONCILIATION).run();
}
async function applyClosedStores(db){
  if(await db.prepare('SELECT id FROM cgma_data_migrations WHERE id=?').bind(CLOSED_STORES_20261228).first())return;
  await db.prepare("UPDATE cgma_merchants SET name='피자마루 목포대점',industry='피자',updated_at=CURRENT_TIMESTAMP WHERE id='cgma-002' AND name LIKE '자담치킨%'").run();
  const row=BBQCG_DEFAULT;
  await db.prepare('INSERT OR IGNORE INTO cgma_merchants(id,name,category,industry,address,phone,membership,visible,sort_order,source) SELECT ?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM cgma_merchants WHERE name=?)')
    .bind(row.id,row.name,row.category,row.industry,row.address,row.phone,row.membership,row.visible,row.sort_order,row.source,row.name).run();
  await db.prepare('INSERT OR IGNORE INTO cgma_data_migrations(id) VALUES(?)').bind(CLOSED_STORES_20261228).run();
}
async function applyTheHTax(db){
  if(await db.prepare('SELECT id FROM cgma_data_migrations WHERE id=?').bind(THEH_TAX_20261228).first())return;
  const row=THEH_TAX_DEFAULT;
  await db.prepare("INSERT OR IGNORE INTO cgma_merchants(id,name,category,industry,address,phone,membership,visible,sort_order,source) SELECT ?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM cgma_merchants WHERE REPLACE(name,' ','')=REPLACE(?,' ',''))")
    .bind(row.id,row.name,row.category,row.industry,row.address,row.phone,row.membership,row.visible,row.sort_order,row.source,row.name).run();
  await db.prepare('INSERT OR IGNORE INTO cgma_data_migrations(id) VALUES(?)').bind(THEH_TAX_20261228).run();
}
async function applySevenBackgate(db){
  if(await db.prepare('SELECT id FROM cgma_data_migrations WHERE id=?').bind(SEVEN_BACKGATE_20261229).first())return;
  const row=SEVEN_BACKGATE_DEFAULT;
  await db.prepare("DELETE FROM cgma_merchants WHERE id='ff9730d2-ca87-4cfb-bd00-0ddac1155bd3' AND name='신규 점포' AND industry='' AND address='' AND phone=''").run();
  await db.prepare('INSERT OR IGNORE INTO cgma_merchants(id,name,category,industry,address,phone,membership,visible,sort_order,source) SELECT ?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM cgma_merchants WHERE name=?)')
    .bind(row.id,row.name,row.category,row.industry,row.address,row.phone,row.membership,row.visible,row.sort_order,row.source,row.name).run();
  await db.prepare('INSERT OR IGNORE INTO cgma_data_migrations(id) VALUES(?)').bind(SEVEN_BACKGATE_20261229).run();
}
const insertStores=(db,stores)=>db.prepare(`INSERT OR IGNORE INTO cgma_merchants(id,name,category,industry,address,phone,membership,visible,sort_order,source)
    SELECT json_extract(value,'$.id'),json_extract(value,'$.name'),json_extract(value,'$.category'),json_extract(value,'$.industry'),json_extract(value,'$.address'),'',json_extract(value,'$.membership'),1,json_extract(value,'$.sort_order'),'registry'
    FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM cgma_merchants m WHERE REPLACE(m.name,' ','')=REPLACE(json_extract(value,'$.name'),' ',''))`).bind(JSON.stringify(stores)).run();
async function applyThreeTier(db){
  if(await db.prepare('SELECT id FROM cgma_data_migrations WHERE id=?').bind(THREE_TIER_20261229).first())return;
  await db.prepare("UPDATE cgma_merchants SET membership='none',updated_at=CURRENT_TIMESTAMP WHERE membership='associate' AND id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(NEVER_JOINED)).run();
  await db.prepare("UPDATE cgma_merchants SET visible=0,membership='none',updated_at=CURRENT_TIMESTAMP WHERE id='cgma-051' AND name='BBQ치킨'").run();
  await insertStores(db,registryStores);
  await db.prepare('INSERT OR IGNORE INTO cgma_data_migrations(id) VALUES(?)').bind(THREE_TIER_20261229).run();
}
// 2026-12-30 회장 결정: BBQ 무안청계점은 회원이 아니므로 비회원으로 두되(지도 표기는 MAP_DISPLAY_WITH), 영업이 확인된 상가를 더 올린다.
const FOLLOWUP_20261230='20261230-member-followup-v1';
async function applyFollowup(db){
  if(await db.prepare('SELECT id FROM cgma_data_migrations WHERE id=?').bind(FOLLOWUP_20261230).first())return;
  await db.prepare("UPDATE cgma_merchants SET membership='none',updated_at=CURRENT_TIMESTAMP WHERE id='cgma-bbqcg' AND membership='associate'").run();
  await insertStores(db,registryStores20261230);
  await db.prepare('INSERT OR IGNORE INTO cgma_data_migrations(id) VALUES(?)').bind(FOLLOWUP_20261230).run();
}
// 2026-12-30 회장 확인: 하마복사·이마트24 목포대점 폐업. 지도에서 숨긴다.
const CLOSED_20261230='20261230-closed-stores-v1';
async function applyClosed20261230(db){
  if(await db.prepare('SELECT id FROM cgma_data_migrations WHERE id=?').bind(CLOSED_20261230).first())return;
  await db.prepare("UPDATE cgma_merchants SET visible=0,updated_at=CURRENT_TIMESTAMP WHERE (id='cgma-r107' AND name='하마복사') OR (id='cgma-r144' AND name='이마트24 목포대점')").run();
  await db.prepare('INSERT OR IGNORE INTO cgma_data_migrations(id) VALUES(?)').bind(CLOSED_20261230).run();
}
// 같은 대표의 정회원 가게가 있어 상권지도에서만 정회원으로 표기하는 상가(표기할 가게: 근거 가게). 회원 확인 화면은 실제 구분을 보여 준다.
const MAP_DISPLAY_WITH={'cgma-bbqcg':'cgma-002'};
const withMapDisplay=rows=>rows.map(row=>MAP_DISPLAY_WITH[row.id]&&rows.some(base=>base.id===MAP_DISPLAY_WITH[row.id]&&base.membership==='regular'&&Number(base.visible)!==0)?{...row,map_membership:'regular'}:row);
async function ready(db){await ensure(db);await seed(db);await reconcileOfficialMembership(db);await applyClosedStores(db);await applyTheHTax(db);await applySevenBackgate(db);await applyThreeTier(db);await applyFollowup(db);await applyClosed20261230(db)}
function input(body){
  const membership=membershipValues.has(body?.membership)?body.membership:'none';
  const category=categoryValues.has(body?.category)?body.category:'life';
  return {
    name:clean(body?.name,160),category,industry:clean(body?.industry,100),address:clean(body?.address,240),
    phone:clean(body?.phone,40),membership,visible:body?.visible===false?0:1,
    sort_order:Math.max(0,Math.min(99999,Number(body?.sort_order)||100))
  };
}
function fallback(includeHidden=false){
  const rows=merchantDefaults.map(row=>['목대부리또','맘스터치 목포대점'].includes(row.name)?{...row,membership:'regular'}:row);
  if(!rows.some(row=>row.name===BHC_DEFAULT.name))rows.push(BHC_DEFAULT);
  rows.push(BBQCG_DEFAULT,THEH_TAX_DEFAULT,SEVEN_BACKGATE_DEFAULT,...registryStores,...registryStores20261230);
  return withMapDisplay(rows).filter(row=>includeHidden||Number(row.visible)!==0).map(row=>includeHidden?adminRow(row):publicRow(row));
}

export async function onRequestGet({request,env,waitUntil}){
  const includeHidden=new URL(request.url).searchParams.get('include_hidden')==='1';
  if(includeHidden){const admin=await cgmaAdmin(request);if(!admin.allowed)return reply({error:admin.reason},admin.status)}
  const db=env.cheonggye_market_notices;
  if(!db)return reply({items:fallback(includeHidden),degraded:true,reason:'merchant_store_unavailable'});
  try{
    await ready(db);
    const query=includeHidden?'SELECT * FROM cgma_merchants ORDER BY sort_order,name':'SELECT * FROM cgma_merchants WHERE visible=1 ORDER BY sort_order,name';
    const result=await db.prepare(query).all();
    const {stores,updatedAt}=await loadMembership(db,{waitUntil:waitUntil&&(job=>waitUntil(job)),fetcher:env.CGMA_MEMBERSHIP_FETCH||fetch});
    const today=kstDate(),rows=(result.results||[]).map(row=>({...row,membership:effectiveMembership(row,stores,today)}));
    const items=withMapDisplay(rows).map(includeHidden?adminRow:publicRow);
    const sync=includeHidden?{membershipSync:{active:Boolean(stores),updatedAt,unmatched:unmatchedStores(rows,stores,today)}}:{};
    return reply({items,...sync},200,includeHidden?'no-store':'public, max-age=30, s-maxage=60');
  }catch(error){console.warn('CGMA merchants fallback active',error?.message||error);return reply({items:fallback(includeHidden),degraded:true,reason:'merchant_load_failed'})}
}
export async function onRequestPost({request,env}){
  const admin=await cgmaAdmin(request);if(!admin.allowed)return reply({error:admin.reason},admin.status);
  const db=env.cheonggye_market_notices;if(!db)return reply({error:'merchant_store_unavailable'},503);
  const value=input(await request.json());if(!value.name)return reply({error:'name_required'},400);
  await ready(db);
  const id=crypto.randomUUID();
  await db.prepare('INSERT INTO cgma_merchants(id,name,category,industry,address,phone,membership,visible,sort_order,source,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id,value.name,value.category,value.industry,value.address,value.phone,value.membership,value.visible,value.sort_order,'admin',admin.user?.email||admin.user?.id||'admin').run();
  const row=await db.prepare('SELECT * FROM cgma_merchants WHERE id=?').bind(id).first();
  return reply({ok:true,item:adminRow(row)},201);
}

export async function onRequestPut({request,env}){
  const admin=await cgmaAdmin(request);if(!admin.allowed)return reply({error:admin.reason},admin.status);
  const db=env.cheonggye_market_notices;if(!db)return reply({error:'merchant_store_unavailable'},503);
  const body=await request.json(),id=clean(body?.id,80),value=input(body);if(!id||!value.name)return reply({error:'id_name_required'},400);
  await ready(db);
  await db.prepare('UPDATE cgma_merchants SET name=?,category=?,industry=?,address=?,phone=?,membership=?,visible=?,sort_order=?,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .bind(value.name,value.category,value.industry,value.address,value.phone,value.membership,value.visible,value.sort_order,admin.user?.email||admin.user?.id||'admin',id).run();
  const row=await db.prepare('SELECT * FROM cgma_merchants WHERE id=?').bind(id).first();if(!row)return reply({error:'merchant_not_found'},404);
  return reply({ok:true,item:adminRow(row)});
}

export async function onRequestDelete({request,env}){
  const admin=await cgmaAdmin(request);if(!admin.allowed)return reply({error:admin.reason},admin.status);
  const db=env.cheonggye_market_notices;if(!db)return reply({error:'merchant_store_unavailable'},503);
  const id=clean(new URL(request.url).searchParams.get('id'),80);if(!id)return reply({error:'id_required'},400);
  await ready(db);const row=await db.prepare('SELECT source FROM cgma_merchants WHERE id=?').bind(id).first();if(!row)return reply({error:'merchant_not_found'},404);
  if(row.source==='legacy-map')await db.prepare('UPDATE cgma_merchants SET visible=0,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(admin.user?.email||admin.user?.id||'admin',id).run();
  else await db.prepare('DELETE FROM cgma_merchants WHERE id=?').bind(id).run();
  return reply({ok:true,id,hidden:row.source==='legacy-map'});
}
