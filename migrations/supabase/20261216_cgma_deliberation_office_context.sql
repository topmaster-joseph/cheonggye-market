-- CGMA deliberation: consume the existing independently approved officer binding.
-- No officer, term or account grants are seeded by this migration.
begin;
-- Persist the verified shop and member identity independently of later edits
-- to the application note. No historic subjects are guessed or backfilled.
alter table private.cgma_new_member_account_approvals add column if not exists verified_store text;
alter table private.cgma_new_member_account_approvals add column if not exists verified_name text;
create table if not exists private.cgma_membership_decision_audit(
 id bigint generated always as identity primary key,
 person_id uuid not null, auth_user_id uuid not null, request_id uuid not null,
 actor_id uuid not null, action text not null check(action in ('approve','revoke')),
 verification_method text, reason text, occurred_at timestamptz not null default clock_timestamp()
);
alter table private.cgma_membership_decision_audit enable row level security;
revoke all on private.cgma_membership_decision_audit from public,anon,authenticated,service_role;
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
  where auth.uid() is not null and b.auth_user_id=auth.uid() and b.enabled
   and (select count(distinct x.person_id) from public.login_identities x where x.auth_user_id=auth.uid() and x.status='active')=1
   and b.permission_role is not null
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
  join auth.users u on u.id=b.auth_user_id and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
  where auth.uid() is not null and b.auth_user_id=auth.uid() and b.enabled
   and (select count(distinct x.person_id) from public.login_identities x where x.auth_user_id=auth.uid() and x.status='active')=1
   and b.permission_role is null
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
-- Persistent regular membership: the verified signup account and the existing
-- approval receipt are the authority; no calendar/term or second claim.
create or replace function private.cgma_verified_join_person(p_user uuid,p_email text)
returns uuid language sql stable security definer set search_path='' as $$
 select case when count(distinct li.person_id)=1 then (array_agg(distinct li.person_id))[1] end
 from public.login_identities li
 join public.people pe on pe.id=li.person_id and pe.status='active'
 join auth.users u on u.id=li.auth_user_id and u.deleted_at is null
 where li.auth_user_id=p_user and li.status='active' and li.email_verified
  and u.email_confirmed_at is not null and lower(li.email)=lower(u.email)
  and lower(u.email)=lower(p_email) and (u.banned_until is null or u.banned_until<=now())
  and (select count(distinct x.person_id) from public.login_identities x where x.auth_user_id=p_user and x.status='active')=1
$$;
revoke all on function private.cgma_verified_join_person(uuid,text) from public,anon,authenticated,service_role;

create or replace function public.cgma_member_manager_context()
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.cgma_deliberation_session_context()->>'authenticated'='true',false)
 and (
  private.is_platform_admin()
  or exists(select 1 from public.tenant_members tm where tm.user_id=auth.uid()
   and tm.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and tm.status='active' and tm.role::text='tenant_admin')
  or coalesce(public.cgma_deliberation_office_context()->>'officeKey'='chair',false)
 )
$$;
revoke all on function public.cgma_member_manager_context() from public,anon,authenticated,service_role;
grant execute on function public.cgma_member_manager_context() to authenticated;

create or replace function public.cgma_member_join_identity()
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.cgma_deliberation_session_context()->>'authenticated'='true',false)
 and private.cgma_verified_join_person(auth.uid(),(select u.email from auth.users u where u.id=auth.uid())) is not null
$$;
revoke all on function public.cgma_member_join_identity() from public,anon,authenticated,service_role;
grant execute on function public.cgma_member_join_identity() to authenticated;

create or replace function public.cgma_member_join_review(p_request uuid,p_method text,p_confirmed boolean,p_note text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); target uuid; req public.site_access_requests%rowtype;
 at_time timestamptz:=clock_timestamp(); verified_store text; verified_name text; old_receipt private.cgma_new_member_account_approvals%rowtype;
begin
 if not public.cgma_member_manager_context() then raise exception 'reviewer_required' using errcode='42501';end if;
 if p_method is null or p_method not in ('in_person','registered_contact') or p_confirmed is distinct from true
  or char_length(coalesce(p_note,''))>1000 then raise exception 'membership_verification_required';end if;
 select * into req from public.site_access_requests r where r.id=p_request and r.site_key='cgma'
  and r.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and r.requested_role::text='member' for update;
 if not found or req.status<>'pending' then raise exception 'request_not_pending';end if;
 verified_store:=btrim(coalesce(req.business_name,''));
 verified_name:=btrim(coalesce(substring(req.applicant_note from '(?n)^신청자 성명: ([^\r\n]+)'), ''));
 if char_length(verified_store) not between 1 and 160 or char_length(verified_name) not between 1 and 100 then raise exception 'membership_subject_required';end if;
 target:=private.cgma_verified_join_person(req.user_id,req.email);
 if target is null then raise exception 'identity_required';end if;
 if target=(public.cgma_deliberation_session_context()->>'personId')::uuid or req.user_id=actor then raise exception 'self_approval_forbidden';end if;
 -- Serialize decisions for the same canonical person across different login accounts.
 perform 1 from public.people where id=target for update;
 select * into old_receipt from private.cgma_new_member_account_approvals where person_id=target for update;
 if found and old_receipt.revoked_at is null then raise exception 'member_already_linked';end if;
 -- Preserve the separately governed same-day assembly fee evidence.
 if exists(select 1 from private.cgma_assembly_2026_special_requests q where q.person_id=target
  and (q.kind<>'same_day_member' or q.status not in ('pending','completed') or q.store_id is null
   or q.joining_fee_confirmed_at is null or q.annual_fee_confirmed_at is null)) then raise exception 'membership_fees_unconfirmed';end if;
 if not public.cgma_member_manager_context() then raise exception 'reviewer_required' using errcode='42501';end if;
 insert into public.site_access_registry(email,site_key,tenant_id,role,status,source,note,plan)
 values(lower(req.email),'cgma',req.tenant_id,'member','active','approved_request',nullif(btrim(coalesce(p_note,'')),''),'standard')
 on conflict(email,site_key,tenant_id,role) do update set status='active',source='approved_request',note=excluded.note,updated_at=at_time;
 insert into public.tenant_members(tenant_id,user_id,role,status) values(req.tenant_id,req.user_id,'member','active')
 on conflict(tenant_id,user_id,role) do update set status='active';
 insert into private.cgma_new_member_account_approvals(person_id,request_id,reviewed_by,reviewed_at,verification_method,revoked_at,revoked_by,revoke_reason,verified_store,verified_name)
 values(target,req.id,actor,at_time,p_method,null,null,null,verified_store,verified_name)
 on conflict(person_id) do update set request_id=excluded.request_id,reviewed_by=actor,reviewed_at=at_time,verification_method=p_method,
  revoked_at=null,revoked_by=null,revoke_reason=null,verified_store=excluded.verified_store,verified_name=excluded.verified_name;
 update public.site_access_requests set status='approved',reviewed_by=actor,reviewed_at=at_time,admin_note=nullif(btrim(coalesce(p_note,'')),'') where id=req.id;
 insert into private.cgma_membership_decision_audit(person_id,auth_user_id,request_id,actor_id,action,verification_method,reason) values(target,req.user_id,req.id,actor,'approve',p_method,nullif(btrim(coalesce(p_note,'')),''));
 return jsonb_build_object('status','approved','accountLinked',true);
end$$;
revoke all on function public.cgma_member_join_review(uuid,text,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.cgma_member_join_review(uuid,text,boolean,text) to authenticated;

create or replace function private.cgma_join_receipt_active(p_person uuid,p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.cgma_new_member_account_approvals a
 join public.site_access_requests r on r.id=a.request_id
 join public.tenant_members tm on tm.user_id=r.user_id and tm.tenant_id=r.tenant_id and tm.role::text='member' and tm.status='active'
 join public.site_access_registry reg on lower(reg.email)=lower(r.email) and reg.site_key='cgma'
  and reg.tenant_id=r.tenant_id and reg.role::text='member' and reg.status='active'
 where a.person_id=p_person and r.user_id=p_user and a.revoked_at is null
  and a.verification_method in ('in_person','registered_contact') and r.site_key='cgma'
  and r.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and r.requested_role::text='member'
  and r.status='approved' and r.reviewed_by=a.reviewed_by and r.reviewed_at=a.reviewed_at
  and private.cgma_verified_join_person(r.user_id,r.email)=a.person_id)
$$;
revoke all on function private.cgma_join_receipt_active(uuid,uuid) from public,anon,authenticated,service_role;

-- Match the already reviewed application to the designated annual fee ledger.
-- The subject is visible only in the applicant's own status or the chair-only
-- decision projection; it is not a public roster lookup.
create or replace function private.cgma_join_fee_subject(p_person uuid,p_user uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('store',a.verified_store,'name',a.verified_name)
 from private.cgma_new_member_account_approvals a join public.site_access_requests r on r.id=a.request_id
 where a.person_id=p_person and r.user_id=p_user and private.cgma_join_receipt_active(p_person,p_user)
$$;
revoke all on function private.cgma_join_fee_subject(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function public.cgma_member_join_status()
returns jsonb language sql stable security definer set search_path='' as $$
 select case when not public.cgma_member_join_identity() then jsonb_build_object('state','unverified')
 when private.cgma_join_receipt_active((public.cgma_deliberation_session_context()->>'personId')::uuid,auth.uid()) then jsonb_build_object('state','approved','feeSubject',private.cgma_join_fee_subject((public.cgma_deliberation_session_context()->>'personId')::uuid,auth.uid()))
 when exists(select 1 from private.cgma_new_member_account_approvals a where a.person_id=(public.cgma_deliberation_session_context()->>'personId')::uuid and a.verification_method is not null)
 then jsonb_build_object('state','blocked')
 else jsonb_build_object('state','unlinked') end
$$;
revoke all on function public.cgma_member_join_status() from public,anon,authenticated,service_role;
grant execute on function public.cgma_member_join_status() to authenticated;

create or replace function public.cgma_member_join_list()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.cgma_member_manager_context() then raise exception 'reviewer_required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('personId',a.person_id,'businessName',r.business_name,
  'approvedAt',a.reviewed_at,'state',case when private.cgma_join_receipt_active(a.person_id,r.user_id) then 'approved' else 'blocked' end)
  order by a.reviewed_at desc)
  from private.cgma_new_member_account_approvals a join public.site_access_requests r on r.id=a.request_id
  where a.verification_method is not null and r.site_key='cgma' and r.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid),'[]'::jsonb);
end$$;
revoke all on function public.cgma_member_join_list() from public,anon,authenticated,service_role;
grant execute on function public.cgma_member_join_list() to authenticated;

create or replace function public.cgma_member_join_revoke(p_person uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a private.cgma_new_member_account_approvals%rowtype; r public.site_access_requests%rowtype;
begin
 if not public.cgma_member_manager_context() then raise exception 'reviewer_required' using errcode='42501';end if;
 if char_length(btrim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'revocation_reason_required';end if;
 perform 1 from public.people where id=p_person for update;
 select * into a from private.cgma_new_member_account_approvals where person_id=p_person for update;
 if not found or a.revoked_at is not null or a.verification_method is null then raise exception 'active_membership_required';end if;
 select * into r from public.site_access_requests where id=a.request_id and site_key='cgma'
  and tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and requested_role::text='member';
 if not found then raise exception 'active_membership_required';end if;
 update private.cgma_new_member_account_approvals set revoked_at=clock_timestamp(),revoked_by=auth.uid(),revoke_reason=btrim(p_reason) where person_id=p_person;
 update public.site_access_registry set status='revoked',updated_at=clock_timestamp() where lower(email)=lower(r.email)
  and site_key='cgma' and tenant_id=r.tenant_id and role::text='member';
 update public.tenant_members set status='revoked' where tenant_id=r.tenant_id and user_id=r.user_id and role::text='member';
 insert into private.cgma_membership_decision_audit(person_id,auth_user_id,request_id,actor_id,action,verification_method,reason) values(p_person,r.user_id,r.id,auth.uid(),'revoke',a.verification_method,btrim(p_reason));
 return jsonb_build_object('status','revoked');
end$$;
revoke all on function public.cgma_member_join_revoke(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.cgma_member_join_revoke(uuid,text) to authenticated;
-- Chair-only canonical membership decision set. Historical revoked receipts
-- are included so no older D1 roster link can restore a revoked permission.
create or replace function public.cgma_member_join_decisions()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.cgma_deliberation_office_context()->>'officeKey'='chair',false) then raise exception 'reviewer_required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('personId',a.person_id,
  'state',case when private.cgma_join_receipt_active(a.person_id,r.user_id) then 'approved' else 'blocked' end,
  'feeSubject',private.cgma_join_fee_subject(a.person_id,r.user_id)))
  from private.cgma_new_member_account_approvals a join public.site_access_requests r on r.id=a.request_id
  where a.verification_method is not null and r.site_key='cgma' and r.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid),'[]'::jsonb);
end$$;
revoke all on function public.cgma_member_join_decisions() from public,anon,authenticated,service_role;
grant execute on function public.cgma_member_join_decisions() to authenticated;
commit;
