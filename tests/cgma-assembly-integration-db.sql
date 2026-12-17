-- Synthetic, disposable database only; test prior lifecycle first.
\set ON_ERROR_STOP on
\ir cgma-assembly-progress-db.sql
do $$begin if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;end $$;
create table public.stores(id uuid primary key,tenant_id uuid not null,name text not null,is_published boolean not null);
insert into public.stores values
 ('30000000-0000-4000-8000-000000000001','c1b26bcc-05f8-4392-b665-ec5c44008e91','fixture shop 1',true),
 ('30000000-0000-4000-8000-000000000002','c1b26bcc-05f8-4392-b665-ec5c44008e91','fixture shop 2',true),
 ('30000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','wrong tenant',true);
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('fixture.session',true))$$;
create table auth.users(id uuid primary key,banned_until timestamptz,deleted_at timestamptz,email text,email_confirmed_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.organization_terms(id uuid primary key,tenant_id uuid,status text,starts_on date,ends_on date);
create table public.organization_officers(id uuid primary key,tenant_id uuid,term_id uuid,office_key text);
create table public.organization_office_rules(tenant_id uuid,office_key text,active boolean);
create table public.site_access_requests(id uuid primary key,user_id uuid,email text,site_key text,tenant_id uuid,requested_role text,status text,reviewed_by uuid,reviewed_at timestamptz,admin_note text,business_name text,applicant_note text);
create table public.site_access_registry(email text,site_key text,tenant_id uuid,role text,status text,source text,note text,plan text,updated_at timestamptz,primary key(email,site_key,tenant_id,role));
create table public.tenant_members(tenant_id uuid,user_id uuid,role text,status text,primary key(tenant_id,user_id,role));
alter table public.people add column display_name text;
alter table public.login_identities add column email_verified boolean default true, add column email text;
insert into auth.users(id) select auth_user_id from public.login_identities;
insert into auth.sessions select id,id,null from auth.users;
create temporary table original as select revision,attendance,published,draft from public.cgma_assembly_2026;
\ir ../migrations/supabase/20261201_cgma_assembly_verified_rsvp.sql
\ir ../migrations/supabase/20261201_cgma_roster_reviewer_authority.sql
\ir ../migrations/supabase/20261201z_cgma_assembly_materials_release.sql
\ir ../migrations/supabase/20261201zz_cgma_special_participation_requests.sql
\ir ../migrations/supabase/20261202_cgma_new_member_account_approval.sql
\ir ../migrations/supabase/20261202_cgma_assembly_2026_open_signup.sql
\ir ../migrations/supabase/20261206_cgma_assembly_2026_prep_checklist.sql
\ir ../migrations/supabase/20261207_cgma_assembly_2026_attendance_set.sql
\ir ../migrations/supabase/20261209_cgma_assembly_2026_attendance_add.sql
\ir ../migrations/supabase/20261209_cgma_assembly_2026_attendance_set_roster.sql
\ir ../migrations/supabase/20261209_cgma_assembly_2026_agenda_owner_presence_mode.sql
\ir ../migrations/supabase/20261214_cgma_assembly_2026_qr_checkin.sql
\ir ../migrations/supabase/20261215_cgma_assembly_2026_role_priority_reports.sql
\ir ../migrations/supabase/20261216_cgma_deliberation_office_context.sql
\ir ../migrations/supabase/20261217154805_cgma_assembly_authority_integration.sql
\ir ../migrations/supabase/20261217154805_cgma_assembly_authority_integration.sql
do $$begin
 if exists(select from public.cgma_assembly_2026 s, original b where (s.revision,s.attendance,s.published,s.draft) is distinct from (b.revision,b.attendance,b.published,b.draft)) then raise exception 'assembly changed';end if;
 if private.cgma_assembly_mode()<>'open' or private.cgma_assembly_special_open('2026-12-17 16:00:00+09') then raise exception 'initial policy';end if;
end $$;
-- Synthetic pre-deadline window in this disposable DB only.
create or replace function private.cgma_assembly_special_open(p_at timestamptz) returns boolean language sql immutable set search_path='' as $$ select true $$;
update public.cgma_assembly_2026 set published=draft||jsonb_build_object('revision',77,'date',(now() at time zone 'Asia/Seoul')::date),attendance='{}',preparation='{"checkinCode":"abcdefghijkl"}' where id=1;
select set_config('request.jwt.claim.sub','',false);
set role anon;
do $$begin
 if public.cgma_assembly_2026_read() ? 'rosterParticipationVersion' then raise exception 'premature activation';end if;
end $$;
reset role;
update private.cgma_assembly_2026_roster_release set enabled=true where id=1;
set role service_role;
select public.cgma_assembly_2026_verified_rsvp('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005','참석','30000000-0000-4000-8000-000000000001','fixture name','01000001234',77,clock_timestamp());
reset role;
set role anon;
do $$declare r jsonb:=public.cgma_assembly_2026_read();begin
 if r->>'materialsReleaseVersion' is distinct from '2' or r->>'rosterParticipationVersion' is distinct from '1' or r?'roster' or r->'published'?'agenda' or r::text like '%01000001234%' then raise exception 'public exposure';end if;
 begin perform public.cgma_assembly_2026_public_rsvp('{"store":"shop","name":"visitor"}');raise exception 'legacy signup';exception when others then if sqlerrm<>'verified_rsvp_required' then raise;end if;end;
 begin perform public.cgma_assembly_2026_checkin('{"code":"abcdefghijkl","name":"fixture name","store":"fixture shop 1"}');raise exception 'anonymous checkin';exception when others then if sqlerrm<>'verified_rsvp_required' then raise;end if;end;
end $$;
reset role;
select set_config('fixture.session','10000000-0000-4000-8000-000000000005',false),set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
update auth.sessions set not_after=now()-interval '1 minute';
set role authenticated;
do $$begin
 if public.cgma_assembly_2026_read()->>'role' is distinct from 'unverified' then raise exception 'expired session';end if;
 begin perform public.cgma_assembly_2026_checkin('{"code":"abcdefghijkl","name":"fixture name","store":"fixture shop 1"}');raise exception 'expired checkin';exception when others then if sqlerrm<>'verified_rsvp_required' then raise;end if;end;
end $$;
reset role;
update auth.sessions set not_after=null;
set role authenticated;
do $$declare r jsonb:=public.cgma_assembly_2026_read();begin
 if r->'attendance'?'verifiedAccount' or r->'attendance'->>'choice' is distinct from '참석' then raise exception 'own projection';end if;
end $$;
select public.cgma_assembly_2026_checkin('{"code":"abcdefghijkl","name":"fixture name","store":"fixture shop 1"}');
reset role;
do $$begin
 if (select attendance->'00000000-0000-4000-8000-000000000005'->>'present' from public.cgma_assembly_2026 where id=1) is distinct from 'true' then raise exception 'self checkin';end if;
end $$;
update private.cgma_assembly_2026_roster_release set enabled=false where id=1;
set role authenticated;
do $$begin
 if public.cgma_assembly_2026_read()->>'rosterParticipationPaused' is distinct from 'true' then raise exception 'unsafe rollback';end if;
 begin perform public.cgma_assembly_2026_public_rsvp('{"store":"shop","name":"visitor"}');raise exception 'reopened signup';exception when others then if sqlerrm<>'verified_rsvp_required' then raise;end if;end;
end $$;
reset role;
