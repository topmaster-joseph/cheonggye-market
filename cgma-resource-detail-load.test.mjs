// 2026-12-15 회귀 방지: 자료실 상세 화면이 없는 요소 때문에 '불러오는 중'에 멈추지 않아야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('./resource/index.html',import.meta.url),'utf8');
const js=readFileSync(new URL('./resource-detail.js',import.meta.url),'utf8');
const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));

function run(search,apiResponse){
  const els={};
  const make=id=>({id,href:'',textContent:'',innerHTML:'',hidden:false,querySelector:()=>null,addEventListener(){}});
  for(const id of ids)els[id]=make(id);
  let replaced=null;
  const ctx={
    URLSearchParams,AbortController,setTimeout,clearTimeout,console:{error(){}},
    location:{search,replace:u=>{replaced=u}},
    window:{CGMA_ROUTE:{route:v=>v}},
    document:{title:'',getElementById:id=>els[id]||null},
    fetch:async()=>apiResponse,
  };
  vm.runInNewContext(js,ctx);
  return {els,ctx,get replaced(){return replaced}};
}
const tick=()=>new Promise(r=>setTimeout(r,20));

test('존재하는 자료는 제목과 본문이 표시된다',async()=>{
  const r=run('?id=bylaws',{ok:true,json:async()=>({item:{id:'bylaws',title:'청계면상인회 정관',section:'essential',body:'## 제1조\n본문'}})});
  await tick();
  assert.equal(r.els.resourceTitle.textContent,'청계면상인회 정관');
  assert.match(r.els.resourceContent.innerHTML,/제1조/);
});
test('API 오류여도 불러오는 중에 멈추지 않는다',async()=>{
  const r=run('?id=nope',{ok:false,json:async()=>({error:'not_found'})});
  await tick();
  assert.notEqual(r.els.resourceTitle.textContent,'자료를 불러오는 중입니다');
});
test('회원등록 자료는 가입 화면으로 이동한다',()=>{
  const r=run('?id=member-registration',{ok:true,json:async()=>({})});
  assert.equal(r.replaced,'/member');
});
