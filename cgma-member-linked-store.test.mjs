// 2026-12-20 회장 질문 「이미 연결된 가게인 경우 어떻게 해?」:
// 연결 신청 기록 없이 이미 내 계정에 연결된 가게(store_members)는 오류 대신 「내 가게 · 연결됨」으로 보이고 바로 AI 혜택으로 간다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const js = readFileSync(new URL('./member.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('./member/index.html', import.meta.url), 'utf8');

test('내 계정에 연결된 가게를 본인 행만 읽어 표시한다', () => {
  assert.match(js, /rest\/v1\/store_members\?select=store_id,role&user_id=eq\.\$\{encodeURIComponent\(uid\)\}/);
  assert.match(js, /linkedStores\.has\(s\.id\)\?' <span class="badge approved">내 가게 · 연결됨<\/span>'/);
  assert.match(js, /'이미 내 가게예요 · AI 혜택 보기':'이 가게를 내 점포로 신청'/);
  assert.match(js, /c\.linked\?'내 계정에 연결된 가게'/, '신청 기록이 없어도 연결 완료 목록에');
});

test('이미 연결된 가게는 오류가 아니라 안내로: 다시 신청하지 않고 AI 혜택으로', () => {
  assert.doesNotMatch(js, /'이미 연결된 점포입니다\.'/);
  assert.match(js, /if\(e\.message==='already_store_member'\)return useLinkedStore\(selectedStore\);/);
  assert.match(js, /if\(linkedStores\.has\(String\(selectedStore\.id\)\)\)return useLinkedStore\(selectedStore\);/);
  assert.match(js, /setMarketingStore\(store\.id,store\.name\)/);
  assert.match(html, /member\.js\?v=20261220-linked/);
});
