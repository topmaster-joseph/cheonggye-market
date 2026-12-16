-- Test-only: 20261215 권한 우선순위(여러 권한 줄 → 가장 높은 권한) · 참석 신청한 로그인 관계자의 경과보고·예산 열람.
\ir cgma-assembly-checkin-db.sql
reset role;
\ir ../migrations/supabase/20261215_cgma_assembly_2026_role_priority_reports.sql
-- 같은 사람에게 권한 줄 두 개(회원 줄이 먼저 나오게) — 운영의 회장 계정과 같은 상황
alter table public.test_workspaces drop constraint test_workspaces_pkey;
create temp table w0 as select * from public.test_workspaces where user_id='10000000-0000-4000-8000-000000000002';
delete from public.test_workspaces where user_id='10000000-0000-4000-8000-000000000002';
insert into public.test_workspaces select user_id,'store_owner',tenant_id,'active' from w0;
insert into public.test_workspaces select * from w0;
-- 운영처럼 작업공간 목록은 같은 단체를 한 줄(점주 줄)만 보여 준다
create or replace function public.current_site_workspaces(p_site text) returns jsonb language sql stable as $$
 select coalesce(jsonb_agg(x),'[]'::jsonb) from (select distinct on (tenant_id) jsonb_build_object('source','registry','tenant_id',tenant_id,'status',status,'role',role) x from public.test_workspaces where user_id=auth.uid() and p_site='cgma' order by tenant_id, (role='tenant_admin')) q
$$;
-- 로그인 관계자(상인회 권한 없음) person 9
insert into public.people values('00000000-0000-4000-8000-000000000009','active');
insert into public.login_identities values('10000000-0000-4000-8000-000000000009','00000000-0000-4000-8000-000000000009','active');
grant select on public.test_workspaces to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb:=public.cgma_assembly_2026_read(); begin
 if r->>'role'<>'officer' then raise exception 'officer with extra member row should stay officer: %',r->>'role'; end if; end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000009',false);
do $$ declare r jsonb:=public.cgma_assembly_2026_read(); begin
 if r->>'role'<>'guest' or (r->>'reportsVisible')::boolean or r->'published' ? 'progress' or r->'published' ? 'budgetLines' or r ? 'roster' then raise exception 'guest before rsvp %',r; end if; end $$;
reset role;
update public.cgma_assembly_2026 set attendance=jsonb_set(attendance,'{00000000-0000-4000-8000-000000000009}',jsonb_build_object('choice','참석','role','guest','approved',false,'present',false,'paid',false,'revision',published->'revision','store','방문','name','손님','at','2026-12-15T08:00:00Z'),true) where id=1;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000009',false);
do $$ declare r jsonb:=public.cgma_assembly_2026_read(); begin
 if not (r->>'reportsVisible')::boolean or not (r->'published' ? 'progress') or not (r->'published' ? 'budgetLines') or r ? 'roster' then raise exception 'guest after rsvp %',r; end if; end $$;
-- 비로그인은 그대로 제한
select set_config('request.jwt.claim.sub','',false);
reset role; set role anon;
do $$ declare r jsonb:=public.cgma_assembly_2026_read(); begin
 if r->>'role'<>'anonymous' or (r->>'reportsVisible')::boolean or r->'published' ? 'progress' then raise exception 'anon %',r; end if; end $$;
reset role;
select 'CGMA_ASSEMBLY_ROLES_DB_TEST_PASS';


-- Chair note: only one expressly bound auth account, even if another account
-- belongs to the same person or is an officer. No actual user data.
reset role;
create table if not exists auth.users(id uuid primary key);
insert into auth.users select auth_user_id from public.login_identities on conflict do nothing;
alter table public.login_identities add column if not exists email text;
alter table public.login_identities add column if not exists email_verified boolean default false;
update public.login_identities set email=auth_user_id::text||'@fixture.invalid',email_verified=true;
create table if not exists public.site_access_registry(email text,tenant_id uuid,role text,status text);
insert into public.site_access_registry select li.email,w.tenant_id,w.role,w.status from public.login_identities li join public.test_workspaces w on w.user_id=li.auth_user_id where w.role='tenant_admin';
\ir ../migrations/supabase/20261216_cgma_assembly_private_chair_note.sql
\ir ../migrations/supabase/20261216_cgma_assembly_private_chair_note.sql
do $$ begin
 if has_function_privilege('anon','public.cgma_assembly_2026_chair_note_read()','execute') or has_function_privilege('anon','public.cgma_assembly_2026_chair_note_save(text,bigint)','execute') or has_table_privilege('authenticated','private.cgma_assembly_2026_chair_note','select') then raise exception 'note privilege leak'; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ begin if public.cgma_assembly_2026_chair_note_read() is not null then raise exception 'unbound note must deny'; end if; end $$;
reset role;
insert into private.cgma_assembly_2026_chair_note(id,owner_auth_user_id,body) values (1,'10000000-0000-4000-8000-000000000001','FIXTURE_ONLY');
-- Simulate an alternative login for the exact same canonical person, also admin.
update public.login_identities set person_id='00000000-0000-4000-8000-000000000001' where auth_user_id='10000000-0000-4000-8000-000000000002';
set role authenticated;
do $$ declare u text; begin
 foreach u in array array['10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000009'] loop
  perform set_config('request.jwt.claim.sub',u,false);
  if public.cgma_assembly_2026_chair_note_read() is not null then raise exception 'nonowner note read'; end if;
  begin perform public.cgma_assembly_2026_chair_note_save('wrong',0); raise exception 'UNEXPECTED_SUCCESS'; exception when others then if sqlerrm<>'not_allowed_or_stale' then raise; end if; end;
 end loop;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ begin
 if public.cgma_assembly_2026_chair_note_read()->>'body' is distinct from 'FIXTURE_ONLY' then raise exception 'owner note missing';end if;
 if public.cgma_assembly_2026_chair_note_save('FIXTURE_EDITED',0)->>'body' is distinct from 'FIXTURE_EDITED' then raise exception 'owner save failed';end if;
 begin perform public.cgma_assembly_2026_chair_note_save('stale',0);raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'not_allowed_or_stale' then raise;end if;end;
 if public.cgma_assembly_2026_read()::text like '%FIXTURE_EDITED%' then raise exception 'private note mixed into assembly';end if;
end $$;
reset role;
update public.site_access_registry set status='inactive' where email='10000000-0000-4000-8000-000000000001@fixture.invalid';
set role authenticated;
do $$ begin if public.cgma_assembly_2026_chair_note_read() is not null then raise exception 'revoked owner read';end if;end $$;
reset role;
select 'CGMA_PRIVATE_CHAIR_NOTE_DB_TEST_PASS';
