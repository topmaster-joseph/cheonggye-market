// 2026-12-29 회장 승인: 상권지도·상가 목록의 정회원/준회원은 회비 명단(원본 구글시트)의 회원연도를 따른다.
// - 올해 회비를 낸 상가, 또는 12월에 다음 해 회비를 미리 낸 상가 = 정회원.
// - 1~2월은 유예: 지난해 정회원도 정회원으로 표시한다. 3월 1일(한국시간)부터 미납 상가는 준회원.
// - 첫 전환일(2027-03-01) 전에는 저장된 정회원 표시를 낮추지 않는다.
// - 명단을 못 읽으면 마지막으로 읽은 명단을 쓰고, 그것도 없으면 저장된 표시를 그대로 쓴다.
export const MEMBERSHIP_SOURCE='https://ekodi.kr/storage/api/control/storage/google/cheonggye-members/public-status';
export const FIRST_ENFORCED='2027-03-01';
const TTL_MS=10*60*1000,MIN_STORES=20;
const norm=value=>String(value??'').replace(/[\s·.,()\-_/]/g,'').toLowerCase();

// 명단과 지도의 상호가 다르게 적힌 곳. 같은 상호가 둘인 「세븐」은 상가명부 주소로 구분한다.
const ALIASES={
  'cgma-006':['메가커피','메카커피'],'cgma-010':['세븐도림'],'cgma-012':['토굽사'],'cgma-013':['빽다방'],'cgma-014':['컴포즈'],
  'cgma-024':['롯데리아'],'cgma-026':['이디야'],'cgma-034':['공차'],'cgma-037':['지에스25'],'cgma-039':['동경야시장'],
  'cgma-055':['도쿄라멘'],'cgma-062':['부리또'],'cgma-072':['맘스터치'],'cgma-thehtax':['에이치세무회계']
};
const SEVEN={store:'세븐',other:'cgma-007',backgate:'cgma-seven-backgate',backgateAddress:'도림리480'};
const isSeven=(id,row)=>id===(norm(row.address).startsWith(SEVEN.backgateAddress)?SEVEN.backgate:SEVEN.other);

export function kstDate(now=Date.now()){return new Date(now+9*3600e3).toISOString().slice(0,10)}
export function yearsFor(merchant,stores){
  const names=new Set([merchant.name,...(ALIASES[merchant.id]||[])].map(norm).filter(Boolean)),years=new Set();
  for(const row of stores||[]){
    const store=norm(row?.store);
    if(store===SEVEN.store?isSeven(merchant.id,row):names.has(store))for(const year of row.years||[])years.add(Number(year));
  }
  return years;
}
export function effectiveMembership(merchant,stores,today){
  if(!stores?.length)return merchant.membership;
  const years=yearsFor(merchant,stores),year=Number(today.slice(0,4)),grace=today.slice(5)<'03-01';
  if(years.has(year)||years.has(year+1)||(grace&&years.has(year-1)))return 'regular';
  if(today<FIRST_ENFORCED&&merchant.membership==='regular')return 'regular';
  // 저장 표시가 비회원이고 납부 기록도 없으면 비회원, 한 번이라도 가입했으면 준회원.
  return merchant.membership==='none'&&!years.size?'none':'associate';
}
// 명단에는 있는데 지도에서 짝을 찾지 못한 상호(관리자에게만 알려 준다).
export function unmatchedStores(merchants,stores,today){
  const year=Number(today.slice(0,4));
  return (stores||[]).filter(row=>(row.years||[]).some(y=>Number(y)>=year-(today.slice(5)<'03-01'?1:0))
    &&!merchants.some(m=>yearsFor(m,[row]).size)).map(row=>row.store+(row.address?` (${row.address})`:''));
}

const valid=data=>data?.ok===true&&Array.isArray(data.stores)&&data.stores.length>=MIN_STORES&&data.stores.every(row=>typeof row?.store==='string'&&Array.isArray(row.years));
async function refresh(db,fetcher,now){
  const response=await fetcher(MEMBERSHIP_SOURCE,{headers:{accept:'application/json'},signal:AbortSignal.timeout(8000)});
  const data=response.ok?await response.json():null;
  if(!valid(data))throw new Error('membership_source_'+response.status);
  const stores=data.stores.map(row=>({store:row.store.slice(0,80),address:String(row.address||'').slice(0,120),years:row.years.map(Number).filter(Number.isInteger)}));
  await db.prepare('INSERT INTO cgma_membership_cache(id,stores,updated_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET stores=excluded.stores,updated_at=excluded.updated_at').bind(JSON.stringify(stores),now).run();
  return stores;
}
// 저장해 둔 명단을 바로 쓰고, 10분이 지났으면 뒤에서 새로 읽는다. 처음 한 번만 기다린다.
export async function loadMembership(db,{waitUntil,fetcher=fetch,now=Date.now()}={}){
  try{
    await db.prepare('CREATE TABLE IF NOT EXISTS cgma_membership_cache(id INTEGER PRIMARY KEY,stores TEXT NOT NULL,updated_at INTEGER NOT NULL)').run();
    const row=await db.prepare('SELECT stores,updated_at FROM cgma_membership_cache WHERE id=1').first();
    const saved=row?JSON.parse(row.stores):null;
    if(saved&&now-Number(row.updated_at)<TTL_MS)return {stores:saved,updatedAt:Number(row.updated_at)};
    const job=refresh(db,fetcher,now);
    if(saved){
      const quiet=job.catch(error=>console.warn('CGMA membership refresh failed',error?.message||error));
      if(waitUntil)waitUntil(quiet);else await quiet;
      return {stores:saved,updatedAt:Number(row.updated_at)};
    }
    return {stores:await job,updatedAt:now};
  }catch(error){console.warn('CGMA membership unavailable',error?.message||error);return {stores:null,updatedAt:0}}
}
