// 2026-12-16 교육은 시작일이 지나면 모집 자동 종료, '모집 연장 마감일'로 연장 가능
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('./cgma-programs.js',import.meta.url),'utf8');
const body=src.slice(src.indexOf('function presentation(p,today){'),src.indexOf('const todayKst='));
const presentation=vm.runInNewContext(body+';presentation');
const edu={category:'교육',status:'모집중',starts_on:'2026-12-03',ends_on:'2026-12-16',apply_url:'/programs/ai-marketing-2026/'};

test('시작 전 교육은 모집 중',()=>{assert.equal(presentation(edu,'2026-12-01').displayStatus,'모집 중');});
test('시작된 교육은 모집 종료(진행 중)로 바뀐다',()=>{
  const r=presentation(edu,'2026-12-10');assert.equal(r.displayStatus,'진행 중');assert.notEqual(r.displayStatus,'모집 중');
});
test('모집 연장 마감일이 오늘 이후면 계속 모집 중',()=>{
  assert.equal(presentation({...edu,apply_until:'2026-12-12'},'2026-12-10').displayStatus,'모집 중');
  assert.equal(presentation({...edu,apply_until:'2026-12-09'},'2026-12-10').displayStatus,'진행 중');
});
test('교육이 아닌 활동은 영향 없음',()=>{
  assert.equal(presentation({...edu,category:'행사·축제'},'2026-12-10').displayStatus,'모집 중');
});
test('관리 화면에 연장 마감일 칸, DB 마이그레이션은 추가만 한다',()=>{
  assert.match(src,/\['apply_until','모집 연장 마감일/);
  const sql=readFileSync(new URL('./migrations/supabase/20261216_cgma_programs_apply_until.sql',import.meta.url),'utf8');
  assert.match(sql,/add column if not exists apply_until date/);assert.doesNotMatch(sql,/drop |delete from/i);
  const app=readFileSync(new URL('./programs/ai-marketing-2026/app.js',import.meta.url),'utf8');
  assert.match(app,/educationStarted/);assert.match(app,/교육이 시작되어 모집이 종료되었습니다/);
});
