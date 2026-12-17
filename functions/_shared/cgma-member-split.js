// #12616: one-time, identity-scoped public roster reconciliation.
export const MIGRATION='20261215-member-split-v1';
export const PIZZA='cgma-002', BBQ='cgma-member-57-2026', ECO='3a5f117f-8b83-46d6-af8b-950deafb51d9';
const address='승달산길 37-1', old='자담치킨&피자마루', pizza='피자마루 목포대점', bbq='비비큐 무안청계점', eco='에코디비즈', ecoAddress='백련동1길 17-4';
const bbqRow={id:BBQ,name:bbq,category:'food',industry:'치킨',address,phone:'',membership:'regular',visible:1,sort_order:21,source:'roster-reconciliation'};
export function correctedFallback(rows){
 const next=rows.map(r=>r.id===PIZZA&&r.name===old&&r.address===address?{...r,name:pizza,industry:'피자'}:r.id===ECO&&r.name===eco?{...r,membership:'associate'}:r);
 if(!next.some(r=>r.id===BBQ||r.name===bbq))next.push(bbqRow);
 return next.sort((a,b)=>a.sort_order-b.sort_order);
}
export async function reconcileMemberSplit(db){
 const marker=()=>db.prepare('SELECT id FROM cgma_data_migrations WHERE id=?').bind(MIGRATION).first();
 if(await marker())return 'already-applied';
 const rows=(await db.prepare('SELECT id,name,address,membership,visible FROM cgma_merchants WHERE id IN (?,?,?) OR name IN (?,?,?,?)').bind(PIZZA,BBQ,ECO,old,pizza,bbq,eco).all()).results||[];
 const p=rows.find(r=>r.id===PIZZA), b=rows.find(r=>r.id===BBQ), e=rows.find(r=>r.id===ECO);
 if(!p||![old,pizza].includes(p.name)||p.address!==address||p.membership!=='regular'||Number(p.visible)!==1||
 !e||e.name!==eco||e.address!==ecoAddress||!['regular','associate'].includes(e.membership)||
 (b&&(b.name!==bbq||b.address!==address||b.membership!=='regular'||Number(b.visible)!==1))||
 rows.some(r=>([old,pizza].includes(r.name)&&r.id!==PIZZA)||(r.name===bbq&&r.id!==BBQ)||(r.name===eco&&r.id!==ECO)))return 'identity-conflict';
 const guard=' AND NOT EXISTS (SELECT 1 FROM cgma_data_migrations WHERE id=?)';
 await db.batch([
 db.prepare("UPDATE cgma_merchants SET name=?,industry='피자',updated_at=CURRENT_TIMESTAMP WHERE id=? AND name=? AND address=?"+guard).bind(pizza,PIZZA,old,address,MIGRATION),
 db.prepare("INSERT OR IGNORE INTO cgma_merchants(id,name,category,industry,address,phone,membership,visible,sort_order,source) SELECT ?,?,'food','치킨',?,'','regular',1,21,'roster-reconciliation' WHERE NOT EXISTS (SELECT 1 FROM cgma_data_migrations WHERE id=?)").bind(BBQ,bbq,address,MIGRATION),
 db.prepare("UPDATE cgma_merchants SET membership='associate',updated_at=CURRENT_TIMESTAMP WHERE id=? AND name=? AND address=? AND membership='regular'"+guard).bind(ECO,eco,ecoAddress,MIGRATION),
 db.prepare("INSERT OR IGNORE INTO cgma_data_migrations(id) SELECT ? WHERE EXISTS (SELECT 1 FROM cgma_merchants WHERE id=? AND name=? AND address=? AND membership='regular') AND EXISTS (SELECT 1 FROM cgma_merchants WHERE id=? AND name=? AND address=? AND membership='regular') AND EXISTS (SELECT 1 FROM cgma_merchants WHERE id=? AND name=? AND membership='associate')").bind(MIGRATION,PIZZA,pizza,address,BBQ,bbq,address,ECO,eco)
 ]);
 return await marker()?'applied':'identity-conflict';
}
