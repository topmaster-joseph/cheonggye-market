-- Test-only fixtures for the waste-bag gift and progress report (20261130c). Disposable empty PostgreSQL only, never production.
\set ON_ERROR_STOP on
do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$;
create schema auth;
create schema private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.people(id uuid primary key,status text not null);
create table public.login_identities(auth_user_id uuid primary key,person_id uuid references public.people(id),status text not null);
create table public.test_workspaces(user_id uuid primary key,role text,tenant_id uuid,status text);
create function public.current_site_workspaces(p_site text) returns jsonb language sql stable as $$
 select coalesce(jsonb_agg(jsonb_build_object('source','registry','tenant_id',tenant_id,'status',status,'role',role)),'[]'::jsonb)
 from public.test_workspaces where user_id=auth.uid() and p_site='cgma'
$$;
create function private.has_tenant_admin_access(p_tenant uuid) returns boolean language sql stable as $$
 select exists(select 1 from public.test_workspaces where user_id=auth.uid() and tenant_id=p_tenant and role='tenant_admin' and status='active')
$$;
create table public.cgma_admin_audit(actor uuid,actor_kind text,subject text,subject_id text,action text,changes jsonb);
insert into public.people select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'active' from generate_series(1,6) i;
insert into public.login_identities select ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,id,'active' from public.people cross join lateral (select right(id::text,12)::int as i) v;
-- Second verified provider for member #3 uses same canonical person.
insert into public.login_identities values('10000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000003','active');
insert into public.test_workspaces values
 ('10000000-0000-4000-8000-000000000001','tenant_admin','c1b26bcc-05f8-4392-b665-ec5c44008e91','active'),
 ('10000000-0000-4000-8000-000000000002','tenant_admin','c1b26bcc-05f8-4392-b665-ec5c44008e91','active'),
 ('10000000-0000-4000-8000-000000000003','member','c1b26bcc-05f8-4392-b665-ec5c44008e91','active'),
 ('10000000-0000-4000-8000-000000000004','tenant_admin','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active'),
 ('10000000-0000-4000-8000-000000000005','member','c1b26bcc-05f8-4392-b665-ec5c44008e91','active'),
 ('10000000-0000-4000-8000-000000000007','member','c1b26bcc-05f8-4392-b665-ec5c44008e91','active');
-- Chair (회장·최고관리자) fixture: officer #1 only.
create function private.is_platform_admin() returns boolean language sql stable as $$ select auth.uid()='10000000-0000-4000-8000-000000000001'::uuid $$;
\ir ../migrations/supabase/20261130_cgma_assembly_2026_proposal.sql
\ir ../migrations/supabase/20261130b_cgma_assembly_2026_confirmed.sql
\ir ../migrations/supabase/20261130c_cgma_assembly_2026_progress_gift.sql
\ir ../migrations/supabase/20261130c_cgma_assembly_2026_progress_gift.sql

set role authenticated;
-- Officer #2 edits: gift is fixed, progress list is validated and kept.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb; d jsonb; base jsonb; begin
 r:=public.cgma_assembly_2026_read();d:=r->'draft';
 if d->>'gift'<>'쓰레기봉투 50L 1묶음' or (d->>'budgetTotal')::int<>595000 or jsonb_array_length(d->'progress')<>8 or d->'agenda'->2->>'title'<>'지난 1년간 경과보고' then raise exception 'seed';end if;
 base:=jsonb_build_object('date','2026-12-17','start','15:00','end','16:00','venue',d->'venue','venueConfirmed',false,'count',50,'agenda',d->'agenda',
   'budgetLines',(select jsonb_agg(l-'amount') from jsonb_array_elements(d->'budgetLines') l),'progress',d->'progress');
 begin perform public.cgma_assembly_2026_write('draft',base||jsonb_build_object('revision',r->'revision','gift','온누리상품권'));raise exception 'voucher accepted';exception when others then if sqlerrm<>'invalid_gift' then raise; end if; end;
 begin perform public.cgma_assembly_2026_write('draft',base||jsonb_build_object('revision',r->'revision','gift','쓰레기봉투 50L 1묶음','progress','[]'::jsonb));raise exception 'empty progress';exception when others then if sqlerrm<>'invalid_progress' then raise; end if; end;
 r:=public.cgma_assembly_2026_write('draft',base||jsonb_build_object('revision',r->'revision','gift','쓰레기봉투 50L 1묶음','progress',(d->'progress')||'[{"period":"2026.11.30","title":"정기총회 일정 확정","detail":"12월 17일"}]'::jsonb));
 if jsonb_array_length(r->'draft'->'progress')<>9 then raise exception 'progress save';end if;
end $$;
-- Chair publishes; member registers; officer records the bag hand-over on the day.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare r jsonb; begin r:=public.cgma_assembly_2026_read();
 r:=public.cgma_assembly_2026_write('publish',jsonb_build_object('confirm',true,'revision',r->'revision'));
 if r->'published'->>'gift'<>'쓰레기봉투 50L 1묶음' or jsonb_array_length(r->'published'->'progress')<>9 or r->'published' ? 'giftAmount' then raise exception 'publication';end if; end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$ declare r jsonb; begin r:=public.cgma_assembly_2026_read();
 if jsonb_array_length(r->'published'->'progress')<>9 or r ? 'draft' then raise exception 'member view';end if;
 perform public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','publishedRevision',r->'published'->'revision')); end $$;
reset role;
-- Simulate event day for check-in only (test DB): move published date back.
update public.cgma_assembly_2026 set published=jsonb_set(published,'{date}','"2026-01-01"');
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb; who text:='00000000-0000-4000-8000-000000000003'; begin r:=public.cgma_assembly_2026_read();
 r:=public.cgma_assembly_2026_write('checkin',jsonb_build_object('person',who,'revision',r->'revision'));
 begin perform public.cgma_assembly_2026_write('gift_record',jsonb_build_object('person',who,'revision',r->'revision','gift','온누리상품권','amount',10000));raise exception 'voucher recorded';exception when others then if sqlerrm<>'invalid_gift' then raise; end if; end;
 r:=public.cgma_assembly_2026_write('gift_record',jsonb_build_object('person',who,'revision',r->'revision','gift','쓰레기봉투 50L 1묶음'));
 if r->'attendance'->who->>'paidGift'<>'쓰레기봉투 50L 1묶음' or r->'attendance'->who ? 'paidAmount' then raise exception 'gift record';end if; end $$;
reset role;
select 'CGMA_ASSEMBLY_PROGRESS_GIFT_DB_TEST_PASS';
