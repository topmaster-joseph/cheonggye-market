-- Candidate: bind an existing organization office to a specific verified login account.
-- No officer is inserted, no existing authority is enlarged, no grant is seeded.
begin;
create table if not exists private.cgma_roster_reviewer_bindings(
 auth_user_id uuid primary key,
 person_id uuid not null references public.people(id),
 officer_id uuid not null references public.organization_officers(id) on delete cascade,
 approved_by uuid not null,
 approved_at timestamptz not null default now(),
 enabled boolean not null default true,
 check(auth_user_id<>approved_by)
);
alter table private.cgma_roster_reviewer_bindings enable row level security;
revoke all on private.cgma_roster_reviewer_bindings from public,anon,authenticated,service_role;
-- The current office, term and account binding must all remain active.
-- Grant provisioning is intentionally absent: only the guarded organization
-- authority workflow may create/revoke bindings after independent chair verification.
create or replace function public.cgma_roster_review_authority()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
  select 1 from private.cgma_roster_reviewer_bindings b
  join public.login_identities li on li.auth_user_id=b.auth_user_id and li.person_id=b.person_id and li.status='active'
  join public.people pe on pe.id=b.person_id and pe.status='active'
  join public.organization_officers o on o.id=b.officer_id
  join public.organization_terms t on t.id=o.term_id and t.tenant_id=o.tenant_id and t.status='current'
  join public.organization_office_rules rule on rule.tenant_id=o.tenant_id and rule.office_key=o.office_key and rule.active
  where b.auth_user_id=auth.uid() and b.enabled and o.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid
   and o.office_key in ('chair','secretary')
   and (now() at time zone 'Asia/Seoul')::date between t.starts_on and t.ends_on
 )
$$;
revoke all on function public.cgma_roster_review_authority() from public,anon,authenticated,service_role;
grant execute on function public.cgma_roster_review_authority() to authenticated;
-- Target can be tested only by a currently authorized reviewer, with no name or email projection.
create or replace function public.cgma_roster_review_target(p_user uuid,p_person uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.cgma_roster_review_authority() and exists(
  select 1 from public.login_identities li join public.people pe on pe.id=li.person_id and pe.status='active'
  where li.auth_user_id=p_user and li.person_id=p_person and li.status='active'
 )
$$;
revoke all on function public.cgma_roster_review_target(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.cgma_roster_review_target(uuid,uuid) to authenticated;
commit;
