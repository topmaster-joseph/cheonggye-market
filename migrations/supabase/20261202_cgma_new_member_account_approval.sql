-- Candidate #10460: evidence of actual account approval, separate from fee receipt
-- and from meeting attendance. No existing approvals are seeded or rewritten.
begin;
create table if not exists private.cgma_new_member_account_approvals(
 person_id uuid primary key references public.people(id),
 request_id uuid not null unique references public.site_access_requests(id),
 reviewed_by uuid not null,
 reviewed_at timestamptz not null
);
-- Existing approval receipt is the persistent membership-account binding.
alter table private.cgma_new_member_account_approvals add column if not exists verification_method text;
alter table private.cgma_new_member_account_approvals add column if not exists revoked_at timestamptz;
alter table private.cgma_new_member_account_approvals add column if not exists revoked_by uuid;
alter table private.cgma_new_member_account_approvals add column if not exists revoke_reason text;
alter table private.cgma_new_member_account_approvals enable row level security;
revoke all on private.cgma_new_member_account_approvals from public,anon,authenticated,service_role;
create or replace function private.cgma_new_member_account_reviewed(p_person uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from private.cgma_new_member_account_approvals a
  join private.cgma_assembly_2026_special_requests q on q.person_id=a.person_id
  join public.site_access_requests r on r.id=a.request_id
  join public.login_identities li on li.auth_user_id=r.user_id and li.person_id=q.person_id and li.status='active'
  join public.people pe on pe.id=q.person_id and pe.status='active'
  join public.tenant_members tm on tm.user_id=r.user_id and tm.tenant_id=r.tenant_id and tm.role::text='member' and tm.status='active'
  join public.site_access_registry reg on lower(reg.email)=lower(r.email) and reg.site_key=r.site_key and reg.tenant_id=r.tenant_id and reg.role::text='member' and reg.status='active'
  where a.person_id=p_person and a.revoked_at is null and q.kind='same_day_member' and q.status in ('pending','completed')
   and q.joining_fee_confirmed_at is not null and q.annual_fee_confirmed_at is not null and q.store_id is not null
   and r.site_key='cgma' and r.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and r.requested_role::text='member'
   and r.status='approved' and r.reviewed_by=a.reviewed_by and r.reviewed_at=a.reviewed_at
   and a.reviewed_at>=greatest(q.joining_fee_confirmed_at,q.annual_fee_confirmed_at)
 )
$$;
revoke all on function private.cgma_new_member_account_reviewed(uuid) from public,anon,authenticated,service_role;
-- After cutover, browser direct writes cannot manufacture or alter CGMA approval
-- evidence. Other sites are unchanged; only the existing trusted review API writes it.
create or replace function private.cgma_new_member_access_request_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare scoped boolean:=false; q private.cgma_assembly_2026_special_requests%rowtype; reviewer_person uuid; target_person uuid;
begin
 if TG_OP<>'INSERT' then scoped:=coalesce(old.site_key='cgma' or old.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid,false);end if;
 if TG_OP<>'DELETE' then scoped:=scoped or coalesce(new.site_key='cgma' or new.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid,false);end if;
 if not scoped or not coalesce((select enabled or cutover_started from private.cgma_assembly_2026_roster_release where id=1),true) then
  if TG_OP='DELETE' then return old;else return new;end if;
 end if;
 -- A new regular-member decision may be completed only by the scoped RPC,
 -- which first writes the protected receipt in the same transaction.
 if TG_OP='UPDATE' and old.status='pending' and new.status='approved'
  and new.site_key='cgma' and new.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid
  and new.requested_role::text='member'
  and new.user_id=old.user_id and new.email=old.email and new.id=old.id
  and new.tenant_id=old.tenant_id and new.site_key=old.site_key and new.requested_role=old.requested_role
  and exists(select 1 from private.cgma_new_member_account_approvals a
   where a.request_id=new.id and a.reviewed_by=new.reviewed_by and a.reviewed_at=new.reviewed_at
    and a.verification_method in ('in_person','registered_contact') and a.revoked_at is null)
 then return new;end if;
 if current_setting('role',true) in ('anon','authenticated') then raise exception 'cgma_review_api_required';end if;
 if TG_OP='DELETE' then return old;end if;
 if new.site_key is distinct from 'cgma' or new.tenant_id is distinct from 'c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid or new.requested_role::text is distinct from 'member' or new.status is distinct from 'approved' then return new;end if;
 if TG_OP='UPDATE' and old.status='approved' then
  if new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at or new.user_id is distinct from old.user_id or new.email is distinct from old.email or new.tenant_id is distinct from old.tenant_id or new.site_key is distinct from old.site_key or new.requested_role is distinct from old.requested_role then raise exception 'cgma_approved_request_immutable';end if;
  return new;
 end if;
 if TG_OP<>'UPDATE' or old.status is distinct from 'pending' or current_setting('role',true) is distinct from 'service_role' then raise exception 'cgma_review_api_required';end if;
 select li.person_id into target_person from public.login_identities li join public.people pe on pe.id=li.person_id and pe.status='active' where li.auth_user_id=new.user_id and li.status='active';
 select b.person_id into reviewer_person from private.cgma_roster_reviewer_bindings b
 join public.login_identities li on li.auth_user_id=b.auth_user_id and li.person_id=b.person_id and li.status='active'
 join public.people pe on pe.id=b.person_id and pe.status='active'
 join public.organization_officers o on o.id=b.officer_id
 join public.organization_terms t on t.id=o.term_id and t.tenant_id=o.tenant_id and t.status='current'
 join public.organization_office_rules rule on rule.tenant_id=o.tenant_id and rule.office_key=o.office_key and rule.active
 where b.auth_user_id=new.reviewed_by and b.enabled and o.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and o.office_key in ('chair','secretary')
 and (now() at time zone 'Asia/Seoul')::date between t.starts_on and t.ends_on;
 if target_person is null or reviewer_person is null or target_person=reviewer_person then raise exception 'officer_required';end if;
 select * into q from private.cgma_assembly_2026_special_requests where person_id=target_person;
 if not found or q.kind<>'same_day_member' or q.status not in ('pending','completed') or q.store_id is null or q.joining_fee_confirmed_at is null or q.annual_fee_confirmed_at is null or new.reviewed_at is null or new.reviewed_at<greatest(q.joining_fee_confirmed_at,q.annual_fee_confirmed_at) or new.reviewed_at>clock_timestamp()+interval '5 seconds' then raise exception 'membership_fees_unconfirmed';end if;
 if not exists(select 1 from public.tenant_members tm where tm.user_id=new.user_id and tm.tenant_id=new.tenant_id and tm.role::text='member' and tm.status='active')
 or not exists(select 1 from public.site_access_registry reg where lower(reg.email)=lower(new.email) and reg.site_key=new.site_key and reg.tenant_id=new.tenant_id and reg.role::text='member' and reg.status='active') then raise exception 'cgma_account_not_active';end if;
 insert into private.cgma_new_member_account_approvals(person_id,request_id,reviewed_by,reviewed_at) values(target_person,new.id,new.reviewed_by,new.reviewed_at)
 on conflict(person_id) do update set request_id=excluded.request_id,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at;
 return new;
end $$;
revoke all on function private.cgma_new_member_access_request_guard() from public,anon,authenticated,service_role;
drop trigger if exists cgma_new_member_access_request_guard on public.site_access_requests;
create trigger cgma_new_member_access_request_guard before insert or update or delete on public.site_access_requests for each row execute function private.cgma_new_member_access_request_guard();

create or replace function public.cgma_assembly_2026_verified_rsvp(
 p_user uuid,p_person uuid,p_choice text,p_store uuid,p_name text,p_phone text,p_published_revision bigint,p_verified_at timestamptz
) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.cgma_assembly_2026%rowtype; rec jsonb; shop text; pending private.cgma_assembly_2026_special_requests%rowtype;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'trusted_server_required';end if;
 if p_user is null or p_person is null or not exists(
   select 1 from public.login_identities li join public.people pe on pe.id=li.person_id
   where li.auth_user_id=p_user and li.person_id=p_person and li.status='active' and pe.status='active'
 ) then raise exception 'identity_required';end if;
 if p_choice is null or p_choice not in ('참석','불참') then raise exception 'invalid_choice';end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if not coalesce((select enabled from private.cgma_assembly_2026_roster_release where id=1),false) then raise exception 'verified_rsvp_unavailable';end if;
 if s.published is null or s.published->'revision' is distinct from to_jsonb(p_published_revision) then raise exception 'stale_revision';end if;
 if not private.cgma_assembly_special_open(clock_timestamp()) then raise exception 'application_closed';end if;
 select * into pending from private.cgma_assembly_2026_special_requests where person_id=p_person and status='pending' for update;
 if pending.person_id is not null and p_choice='참석' then
  if pending.kind='proxy' then raise exception 'pending_proxy_request';end if;
  if pending.store_id is distinct from p_store then raise exception 'special_request_store_mismatch';end if;
 end if;
 rec:=coalesce(s.attendance->p_person::text,'{}'::jsonb);
 if rec->>'present'='true' or rec->>'paid'='true' then raise exception 'attendance_locked';end if;
 if p_choice='참석' then
   if exists(select 1 from private.cgma_assembly_2026_special_requests q where q.person_id=p_person and q.kind='same_day_member' and (q.status='withdrawn' or q.joining_fee_confirmed_at is null or q.annual_fee_confirmed_at is null)) then raise exception 'membership_fees_unconfirmed';end if;
   if exists(select 1 from private.cgma_assembly_2026_special_requests q where q.person_id=p_person and q.kind='same_day_member') and not private.cgma_new_member_account_reviewed(p_person) then raise exception 'membership_approval_required';end if;
   if p_verified_at is null or p_verified_at<clock_timestamp()-interval '20 seconds' or p_verified_at>clock_timestamp()+interval '2 seconds' then raise exception 'roster_verification_stale';end if;
   select name into shop from public.stores where id=p_store and tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and is_published=true;
   if shop is null then raise exception 'store_not_eligible';end if;
   if char_length(btrim(coalesce(p_name,''))) not between 1 and 100 or coalesce(p_phone,'') !~ '^0[0-9]{8,10}$' then raise exception 'invalid_contact';end if;
   -- Both this action and the existing publication/check-in actions lock the same
   -- singleton assembly row, so the test and write cannot interleave with another RSVP.
   if exists(select 1 from jsonb_each(s.attendance) r where r.key<>p_person::text and r.value->>'choice'='참석' and r.value->>'storeId'=p_store::text) then raise exception 'store_already_registered';end if;
   rec:=jsonb_build_object('choice','참석','role','member','approved',true,'present',false,'paid',false,'revision',s.published->'revision',
    'storeId',p_store,'store',shop,'name',btrim(p_name),'phone',p_phone,'participationType','self','rosterVerified',true);
   if pending.kind='same_day_member' or exists(select 1 from private.cgma_assembly_2026_special_requests q where q.person_id=p_person and q.kind='same_day_member' and q.status='completed') then rec:=rec||jsonb_build_object('note','신규신청자');end if;
 else
   rec:=jsonb_build_object('choice','불참','role','member','approved',false,'present',false,'paid',false,'revision',s.published->'revision');
 end if;
 -- The same-day request and verified RSVP share the transaction and assembly row lock.
 if pending.person_id is not null and p_choice='참석' and pending.kind='same_day_member' then
  update private.cgma_assembly_2026_special_requests set status='completed',assembly_requested=true,version=version+1,updated_at=clock_timestamp() where person_id=p_person;
 elsif pending.person_id is not null and p_choice='불참' then
  -- Declining the meeting does not cancel a membership application or its receipts.
  update private.cgma_assembly_2026_special_requests set status=case when pending.kind='proxy' then 'withdrawn' else status end,assembly_requested=false,version=version+1,updated_at=clock_timestamp() where person_id=p_person;
 end if;
 update public.cgma_assembly_2026 set attendance=jsonb_set(s.attendance,array[p_person::text],rec,true),revision=s.revision+1 where id=1;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.cgma_assembly_2026_verified_rsvp(uuid,uuid,text,uuid,text,text,bigint,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_2026_verified_rsvp(uuid,uuid,text,uuid,text,text,bigint,timestamptz) to service_role;
create or replace function public.cgma_assembly_materials_member(p_user uuid,p_person uuid,p_verified_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.cgma_assembly_2026%rowtype; m private.cgma_assembly_materials_release%rowtype;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'trusted_server_required';end if;
 if p_verified_at is null or p_verified_at<clock_timestamp()-interval '20 seconds' or p_verified_at>clock_timestamp()+interval '2 seconds' or not exists(
 select 1 from public.login_identities li join public.people pe on pe.id=li.person_id where li.auth_user_id=p_user and li.person_id=p_person and li.status='active' and pe.status='active'
 ) then raise exception 'verification_required';end if;
 if exists(select 1 from private.cgma_assembly_2026_special_requests q where q.person_id=p_person and q.kind='same_day_member' and (q.status='withdrawn' or q.joining_fee_confirmed_at is null or q.annual_fee_confirmed_at is null)) then raise exception 'verification_required';end if;
 if exists(select 1 from private.cgma_assembly_2026_special_requests q where q.person_id=p_person and q.kind='same_day_member') and not private.cgma_new_member_account_reviewed(p_person) then raise exception 'verification_required';end if;
 select * into strict s from public.cgma_assembly_2026 where id=1;
 if s.published is null then return jsonb_build_object('status','withheld');end if;
 -- The detailed agenda is a member document even after the meeting ends.
 -- Day-of approval applies separately to the progress/financial snapshot.
 select * into m from private.cgma_assembly_materials_release where id=1;
 if not private.cgma_assembly_materials_ready(clock_timestamp()) or m.published_revision is distinct from (s.published->>'revision')::bigint then
   return jsonb_build_object('status','agenda_only','publishedRevision',s.published->'revision','agenda',s.published->'agenda');
 end if;
 return jsonb_build_object('status','released','publishedRevision',m.published_revision,'agenda',s.published->'agenda','materials',m.snapshot);
end $$;
revoke all on function public.cgma_assembly_materials_member(uuid,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_materials_member(uuid,uuid,timestamptz) to service_role;
create or replace function public.cgma_new_member_application(p_action text,p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); who uuid; q private.cgma_assembly_2026_special_requests%rowtype; shop uuid; n text; ph text; sn text; gate boolean;
begin
 if u is null then raise exception 'identity_required';end if;
 select coalesce(enabled or cutover_started,false) into gate from private.cgma_assembly_2026_roster_release where id=1;
 if gate is distinct from true then return jsonb_build_object('enabled',false);end if;
 select li.person_id into who from public.login_identities li join public.people pe on pe.id=li.person_id and pe.status='active' where li.auth_user_id=u and li.status='active';
 if who is null then raise exception 'identity_required';end if;
 if p_action='read' then
  select * into q from private.cgma_assembly_2026_special_requests where person_id=who;
  return jsonb_build_object('enabled',true,'status',coalesce(q.status,'none'),'kind',q.kind,'storeId',q.store_id,'requestedStoreName',q.requested_store_name,'assemblyRequested',q.assembly_requested,'accountApproved',private.cgma_new_member_account_reviewed(who),'joiningFeeConfirmed',q.joining_fee_confirmed_at is not null,'annualFeeConfirmed',q.annual_fee_confirmed_at is not null);
 end if;
 if p_action<>'submit' or p is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>4096 or p->'consent' is distinct from 'true'::jsonb then raise exception 'invalid_input';end if;
 n:=btrim(coalesce(p->>'name',''));ph:=coalesce(p->>'phone','');sn:=btrim(coalesce(p->>'storeName',''));
 if char_length(n) not between 1 and 100 or ph !~ '^0[0-9]{8,10}$' or char_length(sn) not between 1 and 160 then raise exception 'invalid_input';end if;
 perform 1 from public.cgma_assembly_2026 where id=1 for update;
 select * into q from private.cgma_assembly_2026_special_requests where person_id=who for update;
 if found then
  if q.kind<>'same_day_member' or q.status='withdrawn' then raise exception 'existing_request_review_required';end if;
  if q.name<>n or q.phone<>ph or (q.requested_store_name is distinct from sn and not exists(select 1 from public.stores st where st.id=q.store_id and st.name=sn)) then raise exception 'existing_request_review_required';end if;
  return jsonb_build_object('enabled',true,'status',q.status,'alreadyPending',true);
 end if;
 -- Resolve only a unique, exact published CGMA store; otherwise retain the proposed name.
 select case when count(*)=1 then (array_agg(st.id))[1] else null end into shop
 from public.stores st where st.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and st.is_published and st.name=sn;
 insert into private.cgma_assembly_2026_special_requests(person_id,auth_user_id,store_id,kind,name,phone,published_revision,requested_store_name,assembly_requested)
 values(who,u,shop,'same_day_member',n,ph,0,sn,false);
 return jsonb_build_object('enabled',true,'status','pending');
end $$;
revoke all on function public.cgma_new_member_application(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cgma_new_member_application(text,jsonb) to authenticated;
commit;
