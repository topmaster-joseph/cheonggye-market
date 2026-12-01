-- Candidate #10460: requests from delegates or prospective same-day members.
-- A pending request is NOT membership, attendance, voting or gift eligibility.
-- No hosted data or existing participation records are changed by this migration.
begin;
create table if not exists private.cgma_assembly_2026_special_requests(
 person_id uuid primary key references public.people(id),
 auth_user_id uuid not null,
 store_id uuid not null references public.stores(id),
 kind text not null check(kind in ('proxy','same_day_member')),
 name text not null check(char_length(name) between 1 and 100),
 phone text not null check(phone ~ '^0[0-9]{8,10}$'),
 status text not null default 'pending' check(status in ('pending','withdrawn','completed')),
 version bigint not null default 1,
 published_revision bigint not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table private.cgma_assembly_2026_special_requests drop constraint if exists cgma_assembly_2026_special_requests_status_check;
alter table private.cgma_assembly_2026_special_requests add constraint cgma_assembly_2026_special_requests_status_check check(status in ('pending','withdrawn','completed'));
alter table private.cgma_assembly_2026_special_requests add column if not exists joining_fee_confirmed_at timestamptz;
alter table private.cgma_assembly_2026_special_requests add column if not exists annual_fee_confirmed_at timestamptz;
alter table private.cgma_assembly_2026_special_requests add column if not exists fee_confirmed_by uuid;
alter table private.cgma_assembly_2026_special_requests enable row level security;
revoke all on private.cgma_assembly_2026_special_requests from public,anon,authenticated,service_role;
create or replace function private.cgma_assembly_special_open(p_at timestamptz)
returns boolean language sql immutable set search_path='' as $$ select coalesce(p_at<timestamptz '2026-12-17 16:00:00+09',false) $$;
revoke all on function private.cgma_assembly_special_open(timestamptz) from public,anon,authenticated,service_role;
create or replace function public.cgma_assembly_2026_special_request(p_action text,p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); u uuid:=auth.uid(); who uuid; s public.cgma_assembly_2026%rowtype; old private.cgma_assembly_2026_special_requests%rowtype; shop uuid; name text; phone text; kind text; at timestamptz:=clock_timestamp();
begin
 if u is null or c->>'person' is null then raise exception 'identity_required';end if;
 who:=(c->>'person')::uuid;
 if not exists(select 1 from public.login_identities li join public.people pe on pe.id=li.person_id where li.auth_user_id=u and li.person_id=who and li.status='active' and pe.status='active') then raise exception 'identity_required';end if;
 if p_action='stores' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',shops.id,'name',shops.name) order by shops.name,shops.id) from (select st.id,st.name from public.stores st where st.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and st.is_published order by st.name,st.id limit 500) shops),'[]'::jsonb);
 end if;
 if p_action='read' then
  select * into old from private.cgma_assembly_2026_special_requests where person_id=who;
  if not found then return jsonb_build_object('status','none');end if;
  return jsonb_build_object('status',old.status,'version',old.version,'storeId',old.store_id,'kind',old.kind,'name',old.name,'phone',old.phone,'joiningFeeConfirmed',old.joining_fee_confirmed_at is not null,'annualFeeConfirmed',old.annual_fee_confirmed_at is not null);
 end if;
 if p is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>4096 then raise exception 'invalid_input';end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if not coalesce((select enabled from private.cgma_assembly_2026_roster_release where id=1),false) then raise exception 'verified_rsvp_unavailable';end if;
 if s.published is null or p->'publishedRevision' is distinct from s.published->'revision' then raise exception 'stale_revision';end if;
 if not private.cgma_assembly_special_open(at) then raise exception 'application_closed';end if;
 select * into old from private.cgma_assembly_2026_special_requests where person_id=who for update;
 if old.person_id is not null and (p->'version' is distinct from to_jsonb(old.version)) then raise exception 'stale_request';end if;
 if old.person_id is null and p?'version' then raise exception 'stale_request';end if;
 if old.joining_fee_confirmed_at is not null or old.annual_fee_confirmed_at is not null then raise exception 'fee_record_locked';end if;
 if p_action='withdraw' then
  if old.person_id is null or old.status<>'pending' then raise exception 'invalid_request';end if;
  update private.cgma_assembly_2026_special_requests set status='withdrawn',version=version+1,updated_at=at where person_id=who;
  return jsonb_build_object('status','withdrawn');
 end if;
 if p_action<>'submit' or p->'consent' is distinct from 'true'::jsonb then raise exception 'invalid_input';end if;
 if old.person_id is not null and old.updated_at>at-interval '30 seconds' then raise exception 'retry_later';end if;
 if s.attendance->who::text->>'choice'='참석' then raise exception 'already_registered';end if;
 kind:=p->>'kind';
 if old.kind='same_day_member' and kind is distinct from 'same_day_member' then raise exception 'membership_request_kind_locked';end if;
 name:=btrim(coalesce(p->>'name',''));phone:=coalesce(p->>'phone','');
 if kind is null or kind not in ('proxy','same_day_member') or char_length(name) not between 1 and 100 or phone !~ '^0[0-9]{8,10}$' or coalesce(p->>'storeId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'invalid_input';end if;
 shop:=(p->>'storeId')::uuid;
 if not exists(select 1 from public.stores where id=shop and tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and is_published) then raise exception 'store_not_eligible';end if;
 insert into private.cgma_assembly_2026_special_requests(person_id,auth_user_id,store_id,kind,name,phone,published_revision)
 values(who,u,shop,kind,name,phone,(s.published->>'revision')::bigint)
 on conflict(person_id) do update set auth_user_id=excluded.auth_user_id,store_id=excluded.store_id,kind=excluded.kind,name=excluded.name,phone=excluded.phone,status='pending',version=private.cgma_assembly_2026_special_requests.version+1,published_revision=excluded.published_revision,updated_at=at;
 return jsonb_build_object('status','pending');
end $$;
revoke all on function public.cgma_assembly_2026_special_request(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_2026_special_request(text,jsonb) to authenticated;
-- Only an explicitly bound current reviewer can see pending requests. No phone plaintext.
create or replace function public.cgma_assembly_2026_special_queue()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.cgma_roster_review_authority() then raise exception 'officer_required';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('personId',q.person_id,'version',q.version,'kind',q.kind,'storeId',q.store_id,'store',st.name,'name',q.name,'phoneMasked',left(q.phone,3)||'****'||right(q.phone,4),'status',q.status,'note',case when q.kind='same_day_member' then '신규신청자' else '대리 참여' end,'joiningFeeConfirmed',q.joining_fee_confirmed_at is not null,'annualFeeConfirmed',q.annual_fee_confirmed_at is not null) order by q.updated_at desc) from (select * from private.cgma_assembly_2026_special_requests where status='pending' order by updated_at desc limit 100) q join public.stores st on st.id=q.store_id),'[]'::jsonb);
end $$;
revoke all on function public.cgma_assembly_2026_special_queue() from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_2026_special_queue() to authenticated;


-- Record verified receipts, not an actual payment transaction or membership grant.
-- Only an explicitly bound current reviewer, after checking the bank/cash ledger,
-- may set the two independent receipt flags. No applicant supplied paid flags.
create or replace function public.cgma_assembly_2026_confirm_new_member_fees(p_person uuid,p_version bigint,p_joining boolean,p_annual boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare q private.cgma_assembly_2026_special_requests%rowtype; at timestamptz:=clock_timestamp();
begin
 if not public.cgma_roster_review_authority() then raise exception 'officer_required';end if;
 if not coalesce((select enabled from private.cgma_assembly_2026_roster_release where id=1),false) then raise exception 'verified_rsvp_unavailable';end if;
 if p_person is null or p_version is null or (p_joining is distinct from true and p_annual is distinct from true) then raise exception 'invalid_input';end if;
 perform 1 from public.cgma_assembly_2026 where id=1 for update;
 select * into q from private.cgma_assembly_2026_special_requests where person_id=p_person for update;
 if not found or q.kind<>'same_day_member' or q.status<>'pending' or q.version<>p_version then raise exception 'stale_request';end if;
 if exists(select 1 from private.cgma_roster_reviewer_bindings where auth_user_id=auth.uid() and person_id=p_person) then raise exception 'self_review_denied';end if;
 if not exists(select 1 from public.login_identities li join public.people pe on pe.id=li.person_id and pe.status='active' where li.auth_user_id=q.auth_user_id and li.person_id=q.person_id and li.status='active') then raise exception 'identity_required';end if;
 update private.cgma_assembly_2026_special_requests set
 joining_fee_confirmed_at=case when p_joining is true then coalesce(joining_fee_confirmed_at,at) else joining_fee_confirmed_at end,
 annual_fee_confirmed_at=case when p_annual is true then coalesce(annual_fee_confirmed_at,at) else annual_fee_confirmed_at end,
 fee_confirmed_by=auth.uid(),version=version+1,updated_at=at where person_id=p_person;
 insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
 values(auth.uid(),'site_admin','cgma_assembly_2026',p_person::text,'confirm_new_member_fees',jsonb_build_object('joiningFee',case when p_joining is true then 50000 else null end,'annualFee2027',case when p_annual is true then 60000 else null end));
 return jsonb_build_object('status','pending');
end $$;
revoke all on function public.cgma_assembly_2026_confirm_new_member_fees(uuid,bigint,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_2026_confirm_new_member_fees(uuid,bigint,boolean,boolean) to authenticated;
-- Guard the roster approval itself: confirmed contact is insufficient for new applicants.
create or replace function public.cgma_roster_review_target(p_user uuid,p_person uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.cgma_roster_review_authority() and exists(
  select 1 from public.login_identities li join public.people pe on pe.id=li.person_id and pe.status='active'
  where li.auth_user_id=p_user and li.person_id=p_person and li.status='active'
 ) and not exists(
  select 1 from private.cgma_assembly_2026_special_requests q where q.person_id=p_person and q.kind='same_day_member'
   and (q.status='withdrawn' or q.joining_fee_confirmed_at is null or q.annual_fee_confirmed_at is null)
 )
$$;
revoke all on function public.cgma_roster_review_target(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.cgma_roster_review_target(uuid,uuid) to authenticated;

-- Reuse the proven, service-only self RSVP after the new request table exists.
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
  update private.cgma_assembly_2026_special_requests set status='completed',version=version+1,updated_at=clock_timestamp() where person_id=p_person;
 elsif pending.person_id is not null and p_choice='불참' then
  update private.cgma_assembly_2026_special_requests set status='withdrawn',version=version+1,updated_at=clock_timestamp() where person_id=p_person;
 end if;
 update public.cgma_assembly_2026 set attendance=jsonb_set(s.attendance,array[p_person::text],rec,true),revision=s.revision+1 where id=1;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.cgma_assembly_2026_verified_rsvp(uuid,uuid,text,uuid,text,text,bigint,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_2026_verified_rsvp(uuid,uuid,text,uuid,text,text,bigint,timestamptz) to service_role;

-- Block detail delivery even if a prior roster link exists without the new fee checks.
create or replace function public.cgma_assembly_materials_member(p_user uuid,p_person uuid,p_verified_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.cgma_assembly_2026%rowtype; m private.cgma_assembly_materials_release%rowtype;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'trusted_server_required';end if;
 if p_verified_at is null or p_verified_at<clock_timestamp()-interval '20 seconds' or p_verified_at>clock_timestamp()+interval '2 seconds' or not exists(
 select 1 from public.login_identities li join public.people pe on pe.id=li.person_id where li.auth_user_id=p_user and li.person_id=p_person and li.status='active' and pe.status='active'
 ) then raise exception 'verification_required';end if;
 if exists(select 1 from private.cgma_assembly_2026_special_requests q where q.person_id=p_person and q.kind='same_day_member' and (q.status='withdrawn' or q.joining_fee_confirmed_at is null or q.annual_fee_confirmed_at is null)) then raise exception 'verification_required';end if;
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

-- Gate the separate legacy access approval endpoint for this event's new members.
-- Before cutover no existing approval flow is modified. After cutover the API
-- must check the real receipt record; the absence of a record is not proof.
create or replace function public.cgma_new_member_access_review_ready(p_target_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select case when not coalesce((select enabled or cutover_started from private.cgma_assembly_2026_roster_release where id=1),true) then true
 else public.cgma_roster_review_authority() and exists(
  select 1 from private.cgma_assembly_2026_special_requests q
  join public.login_identities li on li.person_id=q.person_id and li.auth_user_id=p_target_user and li.status='active'
  join public.people pe on pe.id=q.person_id and pe.status='active'
  where q.kind='same_day_member' and q.status in ('pending','completed')
   and q.joining_fee_confirmed_at is not null and q.annual_fee_confirmed_at is not null
   and q.fee_confirmed_by is not null
   and not exists(select 1 from private.cgma_roster_reviewer_bindings b where b.auth_user_id=auth.uid() and b.person_id=q.person_id)
 )
 end
$$;
revoke all on function public.cgma_new_member_access_review_ready(uuid) from public,anon,authenticated,service_role;
grant execute on function public.cgma_new_member_access_review_ready(uuid) to authenticated;

commit;
