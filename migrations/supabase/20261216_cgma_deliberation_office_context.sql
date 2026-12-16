-- CGMA deliberation: consume the existing independently approved officer binding.
-- No officer, term or account grants are seeded by this migration.
begin;
create or replace function public.cgma_deliberation_office_context()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((
  select jsonb_build_object(
   'verified',true,'tenantId',o.tenant_id,'personId',b.person_id,'authUserId',b.auth_user_id,
   'officeKey',o.office_key,'currentTerm',true,'active',true,
   'chairAccountVerified',o.office_key='chair')
  from private.cgma_roster_reviewer_bindings b
  join public.login_identities li on li.auth_user_id=b.auth_user_id and li.person_id=b.person_id and li.status='active' and li.email_verified
  join public.people p on p.id=b.person_id and p.status='active'
  join public.organization_officers o on o.id=b.officer_id
  join public.organization_terms t on t.id=o.term_id and t.tenant_id=o.tenant_id and t.status='current'
  join public.organization_office_rules rule on rule.tenant_id=o.tenant_id and rule.office_key=o.office_key and rule.active
  join auth.users u on u.id=b.auth_user_id and (u.banned_until is null or u.banned_until<=now())
  where auth.uid() is not null and b.auth_user_id=auth.uid() and b.enabled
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
commit;
