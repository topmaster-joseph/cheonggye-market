-- CGMA deliberation: consume the existing independently approved officer binding.
-- No officer, term or account grants are seeded by this migration.
begin;
-- Explicit website permission is independent of the statutory officer term.
alter table private.cgma_roster_reviewer_bindings alter column officer_id drop not null;
alter table private.cgma_roster_reviewer_bindings add column if not exists permission_role text;
do $$begin
 if not exists(select 1 from pg_constraint where conname='cgma_binding_permission_role_check' and conrelid='private.cgma_roster_reviewer_bindings'::regclass) then
  alter table private.cgma_roster_reviewer_bindings add constraint cgma_binding_permission_role_check
   check((permission_role is not null and permission_role in ('chair','secretary','treasurer','planning','officer')) or (permission_role is null and officer_id is not null));
 end if;
end$$;
create or replace function public.cgma_deliberation_office_context()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((
  select jsonb_build_object(
   'verified',true,'tenantId','c1b26bcc-05f8-4392-b665-ec5c44008e91','personId',b.person_id,'authUserId',b.auth_user_id,
   'officeKey',b.permission_role,'permissionActive',true,'active',true,'chairAccountVerified',b.permission_role='chair')
  from private.cgma_roster_reviewer_bindings b
  join public.login_identities li on li.auth_user_id=b.auth_user_id and li.person_id=b.person_id and li.status='active' and li.email_verified
  join public.people p on p.id=b.person_id and p.status='active'
  join auth.users u on u.id=b.auth_user_id and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
  where auth.uid() is not null and b.auth_user_id=auth.uid() and b.enabled and b.permission_role is not null
   and exists(select 1 from auth.sessions se where se.user_id=auth.uid() and se.id::text=auth.jwt()->>'session_id' and (se.not_after is null or se.not_after>now()))
  limit 1
 ),(
  select jsonb_build_object(
   'verified',true,'tenantId',o.tenant_id,'personId',b.person_id,'authUserId',b.auth_user_id,
   'officeKey',o.office_key,'currentTerm',true,'permissionActive',true,'active',true,
   'chairAccountVerified',o.office_key='chair')
  from private.cgma_roster_reviewer_bindings b
  join public.login_identities li on li.auth_user_id=b.auth_user_id and li.person_id=b.person_id and li.status='active' and li.email_verified
  join public.people p on p.id=b.person_id and p.status='active'
  join public.organization_officers o on o.id=b.officer_id
  join public.organization_terms t on t.id=o.term_id and t.tenant_id=o.tenant_id and t.status='current'
  join public.organization_office_rules rule on rule.tenant_id=o.tenant_id and rule.office_key=o.office_key and rule.active
  join auth.users u on u.id=b.auth_user_id and (u.banned_until is null or u.banned_until<=now())
  where auth.uid() is not null and b.auth_user_id=auth.uid() and b.enabled and b.permission_role is null
   and o.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid
   and o.office_key in ('chair','secretary','treasurer','planning','officer')
   and (now() at time zone 'Asia/Seoul')::date between t.starts_on and t.ends_on
   and exists(select 1 from auth.sessions s where s.user_id=auth.uid()
    and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
  limit 1
 ),'null'::jsonb)
$$;
revoke all on function public.cgma_deliberation_office_context() from public,anon,authenticated,service_role;
grant execute on function public.cgma_deliberation_office_context() to authenticated;
-- Own session context, including for approved roster claimants who are not officers.
-- The worker verifies the exact account's approved D1 roster link separately.
create or replace function public.cgma_deliberation_session_context()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((
  select jsonb_build_object('authenticated',true,'canonical',true,'active',true,
    'authUserId',auth.uid(),'personId',q.person_id,
    'office',public.cgma_deliberation_office_context())
  from (select distinct li.person_id from public.login_identities li
    join public.people p on p.id=li.person_id and p.status='active'
    where li.auth_user_id=auth.uid() and li.status='active') q
  join auth.users u on u.id=auth.uid() and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=now())
  where auth.uid() is not null
   and (select count(distinct li.person_id) from public.login_identities li where li.auth_user_id=auth.uid() and li.status='active')=1
   and exists(select 1 from auth.sessions s where s.user_id=auth.uid()
     and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
 ),'null'::jsonb)
$$;
revoke all on function public.cgma_deliberation_session_context() from public,anon,authenticated,service_role;
grant execute on function public.cgma_deliberation_session_context() to authenticated;
-- Chair-only target revalidation: the member need not be online to count in the approved roster.
create or replace function public.cgma_deliberation_roster_target(p_user uuid,p_person uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.cgma_deliberation_office_context()->>'officeKey'='chair',false)
 and exists(select 1 from public.login_identities li join public.people pe on pe.id=li.person_id and pe.status='active'
 join auth.users u on u.id=li.auth_user_id and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 where li.auth_user_id=p_user and li.person_id=p_person and li.status='active')
 and (select count(distinct li.person_id) from public.login_identities li where li.auth_user_id=p_user and li.status='active')=1
$$;
revoke all on function public.cgma_deliberation_roster_target(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.cgma_deliberation_roster_target(uuid,uuid) to authenticated;
commit;
