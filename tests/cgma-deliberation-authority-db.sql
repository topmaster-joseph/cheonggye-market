-- Disposable database only. No hosted identities or authorization data.
\set ON_ERROR_STOP on
do $$begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end $$;
create schema auth; create schema private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('fixture.session',true))$$;
create table auth.users(id uuid primary key,banned_until timestamptz,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.people(id uuid primary key,status text);
create table public.login_identities(auth_user_id uuid,person_id uuid,status text,email_verified boolean);
create table public.organization_terms(id uuid primary key,tenant_id uuid,status text,starts_on date,ends_on date);
create table public.organization_officers(id uuid primary key,tenant_id uuid,term_id uuid,office_key text);
create table public.organization_office_rules(tenant_id uuid,office_key text,active boolean);
insert into auth.users(id) select ('10000000-0000-4000-8000-00000000000'||i)::uuid from generate_series(1,5)i;
insert into auth.sessions(id,user_id) select ('20000000-0000-4000-8000-00000000000'||i)::uuid,('10000000-0000-4000-8000-00000000000'||i)::uuid from generate_series(1,5)i;
insert into public.people select ('30000000-0000-4000-8000-00000000000'||i)::uuid,'active' from generate_series(1,4)i;
insert into public.login_identities select ('10000000-0000-4000-8000-00000000000'||i)::uuid,('30000000-0000-4000-8000-00000000000'||case when i=5 then 1 else i end)::uuid,'active',true from generate_series(1,5)i;
insert into public.organization_terms values('40000000-0000-4000-8000-000000000001','c1b26bcc-05f8-4392-b665-ec5c44008e91','current',current_date-30,current_date+30);
insert into public.organization_officers select ('50000000-0000-4000-8000-00000000000'||i)::uuid,'c1b26bcc-05f8-4392-b665-ec5c44008e91','40000000-0000-4000-8000-000000000001',k from (values(1,'chair'),(2,'secretary'),(3,'planning'))x(i,k);
insert into public.organization_office_rules select 'c1b26bcc-05f8-4392-b665-ec5c44008e91',k,true from (values('chair'),('secretary'),('planning'))x(k);
\ir ../migrations/supabase/20261201_cgma_roster_reviewer_authority.sql
\ir ../migrations/supabase/20261216_cgma_deliberation_office_context.sql
\ir ../migrations/supabase/20261216_cgma_deliberation_office_context.sql
do $$begin
 if exists(select 1 from private.cgma_roster_reviewer_bindings) then raise exception 'unexpected grants';end if;
 if has_function_privilege('anon','public.cgma_deliberation_session_context()','execute') or has_table_privilege('authenticated','private.cgma_roster_reviewer_bindings','insert') then raise exception 'public or direct write access';end if;
end$$;
insert into private.cgma_roster_reviewer_bindings(auth_user_id,person_id,officer_id,approved_by)
 select ('10000000-0000-4000-8000-00000000000'||i)::uuid,('30000000-0000-4000-8000-00000000000'||i)::uuid,('50000000-0000-4000-8000-00000000000'||i)::uuid,'10000000-0000-4000-8000-000000000004' from generate_series(1,3)i;
set role authenticated;
do $$declare c jsonb;i int;begin
 for i in 1..5 loop
  perform set_config('fixture.uid','10000000-0000-4000-8000-00000000000'||i,false);
  perform set_config('fixture.session','20000000-0000-4000-8000-00000000000'||i,false);
  c:=public.cgma_deliberation_session_context();
  if c->>'authenticated' is distinct from 'true' then raise exception 'session denied %',i;end if;
  if i<=3 and c->'office'->>'officeKey' is distinct from (array['chair','secretary','planning'])[i] then raise exception 'office wrong %',i;end if;
  if i>3 and c->'office' is distinct from 'null'::jsonb then raise exception 'implicit office %',i;end if;
  if public.cgma_deliberation_roster_target('10000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000004') is distinct from (i=1) then raise exception 'roster target authorization %',i;end if;
 end loop;
 perform set_config('fixture.uid','10000000-0000-4000-8000-000000000001',false);
 perform set_config('fixture.session','20000000-0000-4000-8000-000000000002',false);
 if public.cgma_deliberation_session_context() is distinct from 'null'::jsonb then raise exception 'foreign session accepted';end if;
end$$;
reset role;
delete from auth.sessions where user_id='10000000-0000-4000-8000-000000000001';
set role authenticated;
select set_config('fixture.session','20000000-0000-4000-8000-000000000001',false);
do $$begin if public.cgma_deliberation_session_context() is distinct from 'null'::jsonb or public.cgma_deliberation_office_context() is distinct from 'null'::jsonb then raise exception 'revoked session retained authority';end if;end$$;
reset role;
select 'CGMA_DELIBERATION_AUTHORITY_DB_TEST_PASS';
