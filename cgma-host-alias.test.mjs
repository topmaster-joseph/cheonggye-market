import test from 'node:test';
import assert from 'node:assert/strict';
import { aliasTarget, authRedirectTarget, publicLocation, proxyAlias, isOperationsAdminPath } from './functions/_shared/cgma-host-alias.js';

test('cgma.or.kr tenant surfaces map to ekodi.kr/cgma, platform roots to ekodi.kr',()=>{
  assert.equal(aliasTarget('/admin'),'https://ekodi.kr/cgma/admin');
  assert.equal(aliasTarget('/admin/member','?x=1'),'https://ekodi.kr/cgma/admin/member?x=1');
  assert.equal(aliasTarget('/board/'),'https://ekodi.kr/cgma/board/');
  assert.equal(aliasTarget('/member/accounting'),'https://ekodi.kr/cgma/member/accounting');
  assert.equal(aliasTarget('/workspace-admin.js'),'https://ekodi.kr/workspace-admin.js');
  assert.equal(aliasTarget('/api/i18n/v1/admin/status'),'https://ekodi.kr/api/i18n/v1/admin/status');
  assert.equal(aliasTarget('/cgma/admin/assets/x.js'),'https://ekodi.kr/cgma/admin/assets/x.js');
  assert.equal(aliasTarget('/storage/api/control/storage/google/cheonggye-members'),'https://ekodi.kr/storage/api/control/storage/google/cheonggye-members');
  assert.equal(aliasTarget('/api/finance/v1/x'),'https://ekodi.kr/api/finance/v1/x');
  assert.equal(aliasTarget('/api/cgma/edocs'),'https://ekodi.kr/api/cgma/edocs');
  assert.equal(aliasTarget('/tenant-finance-admin.js'),'https://ekodi.kr/tenant-finance-admin.js');
  // 2026-12-19: 정회원 신청 승인 → /admin/member → /my/?tab=member 가 cgma.or.kr 에서 404였다.
  assert.equal(aliasTarget('/my/','?tab=member'),'https://ekodi.kr/cgma/my/?tab=member');
  assert.equal(aliasTarget('/my'),'https://ekodi.kr/cgma/my');
  assert.equal(aliasTarget('/sosik/embed.js'),'https://ekodi.kr/sosik/embed.js');
  assert.equal(authRedirectTarget('/auth/','?site=cgma&direct=1'),'https://ekodi.kr/auth/?site=cgma&direct=1');
  assert.equal(authRedirectTarget('/authority'),null);
  assert.equal(aliasTarget('/marketing-publish-api/v1/channels','?subject_type=store'),'https://ekodi.kr/marketing-publish-api/v1/channels?subject_type=store');
  assert.equal(aliasTarget('/marketing-publish-apix'),null);
  assert.equal(aliasTarget('/mypage'),null);
});

test('Pages-owned content and Pages APIs stay local',()=>{
  for(const p of ['/','/programs/','/api/notices','/api/ip-archive','/admin-dashboard.js','/member/','/accountingx','/administrator'])assert.equal(aliasTarget(p),null,p);
  assert.ok(isOperationsAdminPath('/operations-admin/'));
});

test('ekodi.kr/cgma redirects come back as cgma.or.kr',()=>{
  assert.equal(publicLocation('https://ekodi.kr/cgma/admin/member'),'https://cgma.or.kr/admin/member');
  assert.equal(publicLocation('/cgma/'),'https://cgma.or.kr/');
  assert.equal(publicLocation('https://ekodi.kr/auth/?x=1'),'https://ekodi.kr/auth/?x=1');
  assert.equal(publicLocation('https://example.com/cgma/'),'https://example.com/cgma/');
});

test('proxy strips cookies both ways, marks loop, and blocks re-entry',async()=>{
  let seen;
  const res=await proxyAlias(new Request('https://cgma.or.kr/admin',{headers:{cookie:'a=b',authorization:'Bearer t'}}),'https://ekodi.kr/cgma/admin',async req=>{seen=req;return new Response('ok',{status:302,headers:{location:'https://ekodi.kr/cgma/admin/',"set-cookie":'s=1'}})});
  assert.equal(seen.headers.get('cookie'),null);
  assert.equal(seen.headers.get('authorization'),'Bearer t');
  assert.equal(seen.headers.get('x-ekodi-cgma-alias'),'1');
  assert.equal(res.headers.get('location'),'https://cgma.or.kr/admin/');
  assert.equal(res.headers.get('set-cookie'),null);
  const loop=await proxyAlias(new Request('https://cgma.or.kr/admin',{headers:{'x-ekodi-cgma-alias':'1'}}),'https://ekodi.kr/cgma/admin',async()=>{throw new Error('must not fetch')});
  assert.equal(loop.status,508);
});

test('every Pages Function under functions/api stays local on cgma.or.kr',async()=>{
  const {readdirSync}=await import('node:fs');
  for(const file of readdirSync(new URL('./functions/api/',import.meta.url))){
    const name=file.replace(/\.js$/,'');
    assert.equal(aliasTarget(`/api/${name}`),null,`/api/${name} must stay on Pages`);
  }
});
