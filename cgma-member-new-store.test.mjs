import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// 2026-12-08 회장 요청: 내 가게 찾기에서 목록에 없으면 바로 상호·사업자번호·매장 전화·대표자 성명/연락처를 받아 가입신청.
const js = await readFile(new URL('./member.js', import.meta.url), 'utf8');
const html = await readFile(new URL('./member/index.html', import.meta.url), 'utf8');
const pick = name => { const s = js.indexOf(`export function ${name}(`); const e = js.indexOf('\n}\n', s); return js.slice(s, e + 2).replace('export ', ''); };
const fns = new Function(`${pick('newStoreData')}${pick('validateNewStore')}${pick('newStoreNote')}return {newStoreData,validateNewStore,newStoreNote};`)();
const good = { store:'에코디비즈', bizNo:'213-13-01959', storePhone:'061-000-0000', type:'', owner:'홍길동', ownerPhone:'010-1234-5678', address:'' };

test('form asks for 상호, 사업자등록번호, 매장 전화번호, 대표자 성명·연락처 with consent', () => {
  for (const id of ['nsName','nsBizNo','nsStorePhone','nsOwner','nsOwnerPhone','nsConsent','nsSubmit']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /<form id="newStoreForm" class="new-store-form hide"/);
});

test('validation requires the five fields, a 10-digit business number, sane phones and consent', () => {
  assert.equal(fns.validateNewStore(good, true), '');
  assert.match(fns.validateNewStore({ ...good, storePhone:'' }, true), /모두 입력/);
  assert.match(fns.validateNewStore({ ...good, bizNo:'123' }, true), /10자리/);
  assert.match(fns.validateNewStore({ ...good, ownerPhone:'0101' }, true), /대표자 연락처/);
  assert.match(fns.validateNewStore(good, false), /동의/);
});

test('note carries every field under labels the admin screen already reads', () => {
  const note = fns.newStoreNote(good);
  for (const line of ['운영 상가명: 에코디비즈','사업자등록번호: 213-13-01959','매장 전화: 061-000-0000','대표자명: 홍길동','대표자 연락처: 010-1234-5678','업종: 미입력']) assert.ok(note.includes(line), line);
});

test('empty search result opens the form and submits a store_owner request', () => {
  assert.match(js, /showNewStoreForm\(!list\.length\)/);
  assert.match(js, /api\(ACCESS,'\/request',\{method:'POST',body:JSON\.stringify\(\{site:SITE,tenant:TENANT,role:'store_owner',note:newStoreNote\(d\),business_name:d\.store,contact_phone:d\.ownerPhone,business_number:d\.bizNo\}\)\}\)/);
  assert.doesNotMatch(js, /관리자 등록이 완료된 뒤 이 목록에 나타납니다/);
});
