-- Test-only: 20261214 총회 출석 QR 체크. Disposable PostgreSQL only, never production.
\ir cgma-assembly-attendance-db.sql
reset role;
\ir ../migrations/supabase/20261214_cgma_assembly_2026_qr_checkin.sql
-- 운영과 같은 감사 기록 제한(관리자 행위만)
alter table public.cgma_admin_audit drop constraint if exists cgma_admin_audit_actor_kind_check;
alter table public.cgma_admin_audit add constraint cgma_admin_audit_actor_kind_check check (actor_kind = any (array['site_admin','pin','roster_manager']));
-- 총회 날짜를 내일로: 확인(dryRun)만 되고 기록은 거절
update public.cgma_assembly_2026 set published=jsonb_set(published,'{date}',to_jsonb(((now() at time zone 'Asia/Seoul')::date+1)::text)) where id=1;
-- 임원: 코드 발급·유지·새로 만들기
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare a jsonb; b jsonb; c jsonb; begin
 a:=public.cgma_assembly_2026_checkin_code(false); b:=public.cgma_assembly_2026_checkin_code(false); c:=public.cgma_assembly_2026_checkin_code(true);
 if a->>'code' !~ '^[a-z0-9]{12}$' or a->>'code'<>b->>'code' or c->>'code'=b->>'code' then raise exception 'code % % %',a,b,c;end if;
 perform set_config('cgma.code',c->>'code',false);
 if public.cgma_assembly_2026_read()::text like '%'||(c->>'code')||'%' then raise exception 'code leaked in read';end if;
end $$;
reset role;
do $$ begin perform set_config('cgma.name',(select value->>'name' from jsonb_each((select attendance from public.cgma_assembly_2026 where id=1)) where value->>'store'='청계상회' limit 1),false); end $$;
-- 비로그인 참석자
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ declare r jsonb; code text:=current_setting('cgma.code'); nm text:=current_setting('cgma.name'); begin
 begin perform public.cgma_assembly_2026_checkin_code(false);raise exception 'UNEXPECTED_SUCCESS';exception when insufficient_privilege then null;end;
 begin perform public.cgma_assembly_2026_checkin(jsonb_build_object('code','wrongcode000','store','청계상회','name',nm));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'invalid_code' then raise;end if;end;
 begin perform public.cgma_assembly_2026_checkin(jsonb_build_object('code',code,'store','','name',nm));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'store_and_name_required' then raise;end if;end;
 r:=public.cgma_assembly_2026_checkin(jsonb_build_object('code',code,'store','청계 상회','name',nm,'dryRun',true));
 if r->>'matched'<>'true' or r->>'eventDay'<>'false' then raise exception 'dry %',r;end if;
 begin perform public.cgma_assembly_2026_checkin(jsonb_build_object('code',code,'store','청계상회','name',nm));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'event_not_started' then raise;end if;end;
end $$;
reset role;
update public.cgma_assembly_2026 set published=jsonb_set(published,'{date}',to_jsonb(((now() at time zone 'Asia/Seoul')::date)::text)) where id=1;
select set_config('cgma.n0',(select count(*) from jsonb_each((select attendance from public.cgma_assembly_2026 where id=1)))::text,false);
-- 총회 당일
set role anon;
do $$ declare r jsonb; code text:=current_setting('cgma.code'); nm text:=current_setting('cgma.name'); a jsonb; n0 int; begin
 n0:=current_setting('cgma.n0')::int;
 r:=public.cgma_assembly_2026_checkin(jsonb_build_object('code',code,'store','청계 상회','name',nm,'mode','proxy'));
 if r->>'status'<>'checked' and r->>'status'<>'already' then raise exception 'checkin %',r;end if;
 r:=public.cgma_assembly_2026_checkin(jsonb_build_object('code',code,'store','청계상회','name',nm));
 if r->>'status'<>'already' then raise exception 'second checkin %',r;end if;
 -- 상호를 다르게 적어도 같은 성명이 한 명이면 그 신청에 체크
 r:=public.cgma_assembly_2026_checkin(jsonb_build_object('code',code,'store','다른이름가게','name','홍길동'));
 if r->>'status'<>'checked' or r->>'store'<>'청계분식' then raise exception 'name-only %',r;end if;
 -- 명단에 없는 현장 참석자 → 등록과 출석
 r:=public.cgma_assembly_2026_checkin(jsonb_build_object('code',code,'store','새가게','name','김현장','mode','self'));
 if r->>'status'<>'walkin' or (r->>'no')::int is null then raise exception 'walkin %',r;end if;
 r:=public.cgma_assembly_2026_checkin(jsonb_build_object('code',code,'store','새 가게','name','김 현장'));
 if r->>'status'<>'already' then raise exception 'walkin repeat %',r;end if;
end $$;
reset role;
do $$ declare a jsonb; begin
 if (select count(*) from jsonb_each((select attendance from public.cgma_assembly_2026 where id=1)))<>current_setting('cgma.n0')::int+1 then raise exception 'walkin count';end if;
 select value into a from jsonb_each((select attendance from public.cgma_assembly_2026 where id=1)) where value->>'name'='홍길동';
 if a->>'present'<>'true' or a->>'presentMode'<>'self' or a->>'checkin'<>'qr' or a->>'approved'<>'true' then raise exception 'record %',a;end if;
 select value into a from jsonb_each((select attendance from public.cgma_assembly_2026 where id=1)) where value->>'name'='김현장';
 if a->>'walkin'<>'true' or a->>'role'<>'public' or a->>'present'<>'true' then raise exception 'walkin record %',a;end if;
 if (select count(*) from public.cgma_admin_audit where action='checkin_code')<1 then raise exception 'audit code';end if;
 if (select count(*) from jsonb_each((select attendance from public.cgma_assembly_2026 where id=1)) where value->>'checkin'='qr' and value->>'checkinAt' is not null)<2 then raise exception 'checkin trail';end if;
 if exists(select 1 from public.cgma_admin_audit where changes::text like '%김현장%' or changes::text like '%새가게%' or changes::text like '%홍길동%') then raise exception 'audit pii';end if;
end $$;
-- 분당 30건 제한
update public.cgma_assembly_2026 set attendance=attendance||(select jsonb_object_agg('t'||i,jsonb_build_object('checkinAt',to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'))) from generate_series(1,30) i) where id=1;
set role anon;
do $$ begin
 begin perform public.cgma_assembly_2026_checkin(jsonb_build_object('code',current_setting('cgma.code'),'store','또가게','name','박또'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'checkin_busy' then raise;end if;end;
end $$;
reset role;
select 'CGMA_ASSEMBLY_CHECKIN_DB_TEST_PASS';
