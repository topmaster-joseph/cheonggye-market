import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync('script.js','utf8'),css=readFileSync('cgma-compact-ui.css','utf8');
test('상권소식은 최신순 줄 목록이고 줄 전체가 출처 링크다',()=>{
  assert.match(js,/<a class="auto-news-card" href="\$\{escapeHtml\(item\.url\)\}"/);
  assert.match(js,/sort\(\(a,b\)=>stamp\(b\)-stamp\(a\)\)/);
  assert.doesNotMatch(js,/출처에서 공고 확인/);
  assert.match(css,/#news \.auto-news-card\{display:grid[^}]*min-height:52px/);
});
