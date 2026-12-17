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
create table auth.users(id uuid primary key,banned_until timestamptz,deleted_at timestamptz,email text,email_confirmed_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.people(id uuid primary key,status text);
create table public.login_identities(auth_user_id uuid,person_id uuid,status text,email_verified boolean,email text);
create table public.organization_terms(id uuid primary key,tenant_id uuid,status text,starts_on date,ends_on date);
create table public.organization_officers(id uuid primary key,tenant_id uuid,term_id uuid,office_key text);
create table public.organization_office_rules(tenant_id uuid,office_key text,active boolean);
insert into auth.users(id,email,email_confirmed_at) select ('10000000-0000-4000-8000-00000000000'||i)::uuid,'fixture'||i||'@example.invalid',now() from generate_series(1,5)i;
insert into auth.sessions(id,user_id) select ('20000000-0000-4000-8000-00000000000'||i)::uuid,('10000000-0000-4000-8000-00000000000'||i)::uuid from generate_series(1,5)i;
insert into public.people select ('30000000-0000-4000-8000-00000000000'||i)::uuid,'active' from generate_series(1,4)i;
insert into public.login_identities select ('10000000-0000-4000-8000-00000000000'||i)::uuid,('30000000-0000-4000-8000-00000000000'||case when i=5 then 1 else i end)::uuid,'active',true,'fixture'||i||'@example.invalid' from generate_series(1,5)i;
insert into public.organization_terms values('40000000-0000-4000-8000-000000000001','c1b26bcc-05f8-4392-b665-ec5c44008e91','current',current_date-30,current_date+30);
insert into public.organization_officers select ('50000000-0000-4000-8000-00000000000'||i)::uuid,'c1b26bcc-05f8-4392-b665-ec5c44008e91','40000000-0000-4000-8000-000000000001',k from (values(1,'chair'),(2,'secretary'),(3,'planning'))x(i,k);
insert into public.organization_office_rules select 'c1b26bcc-05f8-4392-b665-ec5c44008e91',k,true from (values('chair'),('secretary'),('planning'))x(k);
\ir ../migrations/supabase/20261201_cgma_roster_reviewer_authority.sql
-- Minimal canonical membership schema, never a hosted database.
create table public.site_access_requests(id uuid primary key,user_id uuid,email text,site_key text,tenant_id uuid,requested_role text,status text,reviewed_by uuid,reviewed_at timestamptz,admin_note text,business_name text,applicant_note text);
create table public.site_access_registry(email text,site_key text,tenant_id uuid,role text,status text,source text,note text,plan text,updated_at timestamptz,primary key(email,site_key,tenant_id,role));
create table public.tenant_members(tenant_id uuid,user_id uuid,role text,status text,primary key(tenant_id,user_id,role));
create table private.cgma_new_member_account_approvals(person_id uuid primary key,request_id uuid not null unique references public.site_access_requests(id),reviewed_by uuid not null,reviewed_at timestamptz not null,verification_method text,revoked_at timestamptz,revoked_by uuid,revoke_reason text);
create table private.cgma_assembly_2026_special_requests(person_id uuid,kind text,status text,store_id uuid,joining_fee_confirmed_at timestamptz,annual_fee_confirmed_at timestamptz);
create function private.is_platform_admin() returns boolean language sql stable security definer set search_path='' as $$select auth.uid()='10000000-0000-4000-8000-000000000002'::uuid$$;
\ir ../migrations/supabase/20261216_cgma_deliberation_office_context.sql
\ir ../migrations/supabase/20261216_cgma_deliberation_office_context.sql
do $$begin
 if exists(select 1 from private.cgma_roster_reviewer_bindings) then raise exception 'unexpected grants';end if;
 if has_function_privilege('anon','public.cgma_deliberation_session_context()','execute') or has_table_privilege('authenticated','private.cgma_membership_decision_audit','insert') or has_table_privilege('authenticated','private.cgma_roster_reviewer_bindings','insert') then raise exception 'public or direct write access';end if;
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
-- A new explicit chair permission does not depend on an organization term.
update private.cgma_roster_reviewer_bindings set officer_id=null,permission_role='chair' where auth_user_id='10000000-0000-4000-8000-000000000001';
delete from public.organization_terms;
insert into auth.sessions(id,user_id) values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
insert into public.tenant_members values('c1b26bcc-05f8-4392-b665-ec5c44008e91','10000000-0000-4000-8000-000000000003','tenant_admin','active');
insert into public.site_access_requests(id,user_id,email,site_key,tenant_id,requested_role,status,business_name,applicant_note)
 values('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','fixture4@example.invalid','cgma','c1b26bcc-05f8-4392-b665-ec5c44008e91','member','pending','fixture-store','신청자 성명: fixture-member');
set role authenticated;
do $$declare c jsonb;begin
 perform set_config('fixture.uid','10000000-0000-4000-8000-000000000001',false);
 perform set_config('fixture.session','20000000-0000-4000-8000-000000000001',false);
 if not public.cgma_member_manager_context() then raise exception 'chair permission depended on term';end if;
 c:=public.cgma_member_join_review('60000000-0000-4000-8000-000000000001','in_person',true,'fixture confirmation');
 if c->>'accountLinked' is distinct from 'true' then raise exception 'join not bound';end if;
 perform set_config('fixture.uid','10000000-0000-4000-8000-000000000004',false);
 perform set_config('fixture.session','20000000-0000-4000-8000-000000000004',false);
 if public.cgma_member_join_status()->>'state' is distinct from 'approved' then raise exception 'membership not active';end if;
 if public.cgma_member_join_status()->'feeSubject'->>'name' is distinct from 'fixture-member' then raise exception 'reviewed fee subject missing';end if;
 begin
  perform public.cgma_member_join_revoke('30000000-0000-4000-8000-000000000004','fixture revoke');
  raise exception 'ordinary member allowed to revoke';
 exception when insufficient_privilege then null;end;
 perform set_config('fixture.uid','10000000-0000-4000-8000-000000000003',false);
 perform set_config('fixture.session','20000000-0000-4000-8000-000000000003',false);
 if not public.cgma_member_manager_context() then raise exception 'site manager denied';end if;
 perform public.cgma_member_join_revoke('30000000-0000-4000-8000-000000000004','fixture explicit revoke');
 perform set_config('fixture.uid','10000000-0000-4000-8000-000000000004',false);
 perform set_config('fixture.session','20000000-0000-4000-8000-000000000004',false);
 if public.cgma_member_join_status()->>'state' is distinct from 'blocked' then raise exception 'revocation failed';end if;
 perform set_config('fixture.uid','10000000-0000-4000-8000-000000000002',false);
 perform set_config('fixture.session','20000000-0000-4000-8000-000000000002',false);
 if not public.cgma_member_manager_context() then raise exception 'platform manager denied';end if;
end$$;
reset role;
do $$begin
 if (select count(*) from private.cgma_membership_decision_audit where action='approve')<>1 or (select count(*) from private.cgma_membership_decision_audit where action='revoke')<>1 then raise exception 'membership audit missing';end if;
 if (select verified_name from private.cgma_new_member_account_approvals where person_id='30000000-0000-4000-8000-000000000004') is distinct from 'fixture-member' then raise exception 'verified subject not preserved';end if;
end$$;
select 'CGMA_DELIBERATION_AUTHORITY_DB_TEST_PASS';
