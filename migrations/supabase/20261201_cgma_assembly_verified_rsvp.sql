-- CGMA-10460 candidate: service-verified self RSVP, disabled until coordinated release.
-- Existing owner-repo psql migration convention; never rerun the historic data seed.
begin;
create table if not exists private.cgma_assembly_2026_roster_release(
 id integer primary key check(id=1), enabled boolean not null default false,
 cutover_started boolean not null default false
);
alter table private.cgma_assembly_2026_roster_release enable row level security;
revoke all on private.cgma_assembly_2026_roster_release from public,anon,authenticated,service_role;
alter table private.cgma_assembly_2026_roster_release add column if not exists cutover_started boolean not null default false;
insert into private.cgma_assembly_2026_roster_release(id,enabled) values(1,false) on conflict(id) do nothing;
-- The public read capability is reversible; the security cutover is not.
-- Disabling the feature after activation pauses writes instead of reopening the unverified legacy RPC.
create or replace function private.cgma_assembly_2026_roster_cutover_guard()
returns trigger language plpgsql set search_path='' as $$
begin
 if TG_OP='DELETE' then raise exception 'roster_release_row_required';end if;
 new.cutover_started:=old.cutover_started or old.enabled or new.enabled or new.cutover_started;
 return new;
end $$;
revoke all on function private.cgma_assembly_2026_roster_cutover_guard() from public,anon,authenticated,service_role;
drop trigger if exists cgma_assembly_roster_cutover_guard on private.cgma_assembly_2026_roster_release;
create trigger cgma_assembly_roster_cutover_guard before update or delete on private.cgma_assembly_2026_roster_release for each row execute function private.cgma_assembly_2026_roster_cutover_guard();
update private.cgma_assembly_2026_roster_release set cutover_started=true where enabled and not cutover_started;


-- Only the existing trusted server-side broker may call this function, after validating
-- the caller JWT and rechecking the approved canonical person's roster link.
-- No browser role can execute it. No new service key is issued by this migration.
create or replace function public.cgma_assembly_2026_verified_rsvp(
 p_user uuid,p_person uuid,p_choice text,p_store uuid,p_name text,p_phone text,p_published_revision bigint,p_verified_at timestamptz
) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.cgma_assembly_2026%rowtype; rec jsonb; shop text;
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
 rec:=coalesce(s.attendance->p_person::text,'{}'::jsonb);
 if rec->>'present'='true' or rec->>'paid'='true' then raise exception 'attendance_locked';end if;
 if p_choice='참석' then
   if p_verified_at is null or p_verified_at<clock_timestamp()-interval '20 seconds' or p_verified_at>clock_timestamp()+interval '2 seconds' then raise exception 'roster_verification_stale';end if;
   select name into shop from public.stores where id=p_store and tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and is_published=true;
   if shop is null then raise exception 'store_not_eligible';end if;
   if char_length(btrim(coalesce(p_name,''))) not between 1 and 100 or coalesce(p_phone,'') !~ '^0[0-9]{8,10}$' then raise exception 'invalid_contact';end if;
   -- Both this action and the existing publication/check-in actions lock the same
   -- singleton assembly row, so the test and write cannot interleave with another RSVP.
   if exists(select 1 from jsonb_each(s.attendance) r where r.key<>p_person::text and r.value->>'choice'='참석' and r.value->>'storeId'=p_store::text) then raise exception 'store_already_registered';end if;
   rec:=jsonb_build_object('choice','참석','role','member','approved',true,'present',false,'paid',false,'revision',s.published->'revision',
    'storeId',p_store,'store',shop,'name',btrim(p_name),'phone',p_phone,'participationType','self','rosterVerified',true);
 else
   rec:=jsonb_build_object('choice','불참','role','member','approved',false,'present',false,'paid',false,'revision',s.published->'revision');
 end if;
 update public.cgma_assembly_2026 set attendance=jsonb_set(s.attendance,array[p_person::text],rec,true),revision=s.revision+1 where id=1;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.cgma_assembly_2026_verified_rsvp(uuid,uuid,text,uuid,text,text,bigint,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_2026_verified_rsvp(uuid,uuid,text,uuid,text,text,bigint,timestamptz) to service_role;

create or replace function public.cgma_assembly_2026_read()
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; result jsonb; masked jsonb;
begin
 select * into strict s from public.cgma_assembly_2026 where id=1;
 if c->>'role'='officer' then
  select coalesce(jsonb_object_agg(r.key,case when r.value?'phone' then r.value||jsonb_build_object('phone',left(r.value->>'phone',3)||'****'||right(r.value->>'phone',4)) else r.value end),'{}'::jsonb) into masked from jsonb_each(s.attendance) r;
  result:=jsonb_build_object('role','officer','chair',coalesce((c->>'chair')::boolean,false),'revision',s.revision,'draft',s.draft,'published',s.published,'attendance',masked,'ownAttendance',s.attendance->(c->>'person'));
 else
  result:=jsonb_build_object('role',c->>'role','published',s.published,'attendance',s.attendance->(c->>'person'));
 end if;
 if coalesce((select enabled from private.cgma_assembly_2026_roster_release where id=1),false) then result:=result||'{"rosterParticipationVersion":1}'::jsonb;
 elsif coalesce((select cutover_started from private.cgma_assembly_2026_roster_release where id=1),true) then result:=result||'{"rosterParticipationPaused":true}'::jsonb;end if;
 return result;
end $$;
revoke all on function public.cgma_assembly_2026_read() from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_read() to anon,authenticated;

create or replace function public.cgma_assembly_2026_write(p_action text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); role_name text:=c->>'role'; who text:=c->>'person';
 is_chair boolean:=coalesce((c->>'chair')::boolean,false);
 s public.cgma_assembly_2026%rowtype; rec jsonb; target text; item jsonb; agenda jsonb:='[]'::jsonb; lines jsonb:='[]'::jsonb;
 qty bigint; unit bigint; total bigint:=0; n integer; newpub jsonb; progress jsonb:='[]'::jsonb;
begin
 if role_name not in ('officer','member','guest') or who is null then raise exception 'login_or_identity_required'; end if;
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>32000 then raise exception 'invalid_payload'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if p_action in ('survey_vote','survey_set') then raise exception 'survey_closed';
 elsif p_action='rsvp' then
  if coalesce((select enabled or cutover_started from private.cgma_assembly_2026_roster_release where id=1),true) then raise exception 'verified_rsvp_required';end if;
  if s.published is null or coalesce(p->>'choice','') not in ('참석','불참') then raise exception 'rsvp_unavailable';end if;
  if p->'publishedRevision' is distinct from s.published->'revision' then raise exception 'stale_revision';end if;
  rec:=coalesce(s.attendance->who,'{}'::jsonb);
  if rec->>'present'='true' or rec->>'paid'='true' then raise exception 'attendance_locked';end if;
  rec:=jsonb_build_object('choice',p->>'choice','role',role_name,'approved',role_name in ('officer','member'),'present',false,'paid',false,'revision',s.published->'revision');
  s.attendance:=jsonb_set(s.attendance,array[who],rec,true);
 else
  if role_name<>'officer' then raise exception 'officer_required';end if;
  if p->'revision' is distinct from to_jsonb(s.revision) then raise exception 'stale_revision';end if;
  if p_action='draft' then
   if p->>'date' is distinct from '2026-12-17' or coalesce(p->>'start','')<>'15:00' or coalesce(p->>'end','')<>'16:00' then raise exception 'date_confirmed';end if;
   if char_length(btrim(coalesce(p->>'venue',''))) not between 1 and 100 or jsonb_typeof(p->'venueConfirmed') is distinct from 'boolean' then raise exception 'invalid_venue';end if;
   if coalesce(p->>'gift','') <> '쓰레기봉투 50L 1묶음' then raise exception 'invalid_gift';end if;
   if jsonb_typeof(p->'count') is distinct from 'number' or coalesce(p->>'count','') !~ '^[0-9]{1,3}$' then raise exception 'invalid_count';end if;
   n:=(p->>'count')::integer; if n not between 1 and 500 then raise exception 'invalid_count';end if;
   if jsonb_typeof(p->'agenda') is distinct from 'array' or jsonb_array_length(p->'agenda') not between 1 and 15 then raise exception 'invalid_agenda';end if;
   for item in select value from jsonb_array_elements(p->'agenda') loop
    if jsonb_typeof(item)<>'object' or char_length(btrim(coalesce(item->>'title',''))) not between 1 and 80
       or char_length(coalesce(item->>'time',''))>20 or coalesce(item->>'kind','') not in ('진행','보고','심의·의결')
       or char_length(coalesce(item->>'detail',''))>400 then raise exception 'invalid_agenda';end if;
    agenda:=agenda||jsonb_build_array(jsonb_build_object('time',btrim(coalesce(item->>'time','')),'kind',item->>'kind','title',btrim(item->>'title'),'detail',btrim(coalesce(item->>'detail',''))));
   end loop;
   if jsonb_typeof(p->'budgetLines') is distinct from 'array' or jsonb_array_length(p->'budgetLines') not between 1 and 20 then raise exception 'invalid_budget';end if;
   for item in select value from jsonb_array_elements(p->'budgetLines') loop
    if jsonb_typeof(item)<>'object' or char_length(btrim(coalesce(item->>'item',''))) not between 1 and 60 or char_length(coalesce(item->>'basis',''))>160
       or coalesce(item->>'qty','') !~ '^[0-9]{1,5}$' or coalesce(item->>'unit','') !~ '^[0-9]{1,8}$' then raise exception 'invalid_budget';end if;
    qty:=(item->>'qty')::bigint; unit:=(item->>'unit')::bigint;
    if qty*unit>10000000 then raise exception 'invalid_budget';end if;
    total:=total+qty*unit;
    lines:=lines||jsonb_build_array(jsonb_build_object('item',btrim(item->>'item'),'basis',btrim(coalesce(item->>'basis','')),'qty',qty,'unit',unit,'amount',qty*unit));
   end loop;
   if total>50000000 then raise exception 'invalid_budget';end if;
   if jsonb_typeof(p->'progress') is distinct from 'array' or jsonb_array_length(p->'progress') not between 1 and 40 then raise exception 'invalid_progress';end if;
   for item in select value from jsonb_array_elements(p->'progress') loop
    if jsonb_typeof(item)<>'object' or char_length(btrim(coalesce(item->>'title',''))) not between 1 and 80
       or char_length(coalesce(item->>'period',''))>30 or char_length(coalesce(item->>'detail',''))>300 then raise exception 'invalid_progress';end if;
    progress:=progress||jsonb_build_array(jsonb_build_object('period',btrim(coalesce(item->>'period','')),'title',btrim(item->>'title'),'detail',btrim(coalesce(item->>'detail',''))));
   end loop;
   s.draft:=s.draft||jsonb_build_object('date','2026-12-17','start','15:00','end','16:00','venue',btrim(p->>'venue'),'venueConfirmed',(p->>'venueConfirmed')::boolean,
     'gift',p->>'gift','count',n,'agenda',agenda,'budgetLines',lines,'budgetTotal',total,'progress',progress);
   s.draft_editor:=who::uuid;
  elsif p_action in ('publish','withdraw') then
   -- 공개·공개취소는 회장(최고관리자) 단독 승인. 다른 임원의 추가 승인은 요구하지 않는다.
   if not is_chair then raise exception 'chair_required';end if;
   if p->'confirm' is distinct from 'true'::jsonb then raise exception 'confirmation_required';end if;
   if p_action='withdraw' then
    if s.published is null then raise exception 'not_published';end if;
    if exists(select 1 from jsonb_each(s.attendance) r where r.value->>'present'='true' or r.value->>'paid'='true') then raise exception 'attendance_locked';end if;
    s.published:=null;
   else
    if s.draft->>'date' is distinct from '2026-12-17' or jsonb_typeof(s.draft->'agenda')<>'array' or jsonb_typeof(s.draft->'budgetLines')<>'array'
       or jsonb_typeof(s.draft->'agenda'->0)<>'object' or jsonb_typeof(s.draft->'progress')<>'array' or s.draft->>'gift' is distinct from '쓰레기봉투 50L 1묶음' then raise exception 'plan_not_final';end if;
    newpub:=jsonb_build_object('title',s.draft->'title','theme',s.draft->'theme','year',s.draft->'year','edition',s.draft->'edition','date',s.draft->'date',
      'start',s.draft->'start','end',s.draft->'end','venue',s.draft->'venue','venueConfirmed',s.draft->'venueConfirmed','audience',s.draft->'audience',
      'count',s.draft->'count','gift',s.draft->'gift','meal',s.draft->'meal','agenda',s.draft->'agenda','progress',s.draft->'progress',
      'budgetLines',s.draft->'budgetLines','budgetTotal',s.draft->'budgetTotal','approvedBy','chair');
    if s.published is not null and (s.published-'revision')=newpub then raise exception 'unchanged_publication';end if;
    s.published:=newpub||jsonb_build_object('revision',s.revision+1);
    -- Date and time are fixed, so existing registrations remain valid for the new revision.
    select coalesce(jsonb_object_agg(r.key,r.value||jsonb_build_object('revision',s.revision+1)),'{}'::jsonb) into s.attendance from jsonb_each(s.attendance) r;
   end if;
   s.survey_open:=false;
  elsif p_action in ('approve_guest','checkin','gift_record') then
   target:=p->>'person';rec:=s.attendance->target;
   if s.published is null or rec is null or rec->>'choice'<>'참석' or rec->'revision' is distinct from s.published->'revision' then raise exception 'attendance_unavailable';end if;
   if p_action='approve_guest' then
    if coalesce((select enabled or cutover_started from private.cgma_assembly_2026_roster_release where id=1),true) then raise exception 'verified_rsvp_required';end if;
    if rec->>'role'<>'guest' or rec->>'approved'='true' then raise exception 'invalid_approval';end if;
    rec:=rec||'{"approved":true}'::jsonb;
   elsif p_action='checkin' then
    if coalesce((select enabled or cutover_started from private.cgma_assembly_2026_roster_release where id=1),true) and rec->>'rosterVerified' is distinct from 'true' then raise exception 'verified_rsvp_required';end if;
    if (now() at time zone 'Asia/Seoul')::date < (s.published->>'date')::date then raise exception 'event_not_started';end if;
    if rec->>'approved'<>'true' or rec->>'present'='true' then raise exception 'invalid_checkin';end if;
    rec:=rec||'{"present":true}'::jsonb;
   else
    if rec->>'present'<>'true' or rec->>'paid'='true' or p->>'gift' is distinct from '쓰레기봉투 50L 1묶음' then raise exception 'invalid_gift';end if;
    rec:=rec||jsonb_build_object('paid',true,'paidGift',p->>'gift');
   end if;
   s.attendance:=jsonb_set(s.attendance,array[target],rec,false);
  else raise exception 'unknown_action';
  end if;
 end if;
 update public.cgma_assembly_2026 set revision=s.revision+1,draft=s.draft,draft_editor=s.draft_editor,published=s.published,attendance=s.attendance,survey_open=s.survey_open where id=1;
 -- No attendee PII in audit changes.
 insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
 select auth.uid(),'site_admin','cgma_assembly_2026','1',p_action,jsonb_build_object('revision',s.revision+1,'chair',is_chair) where role_name='officer';
 return public.cgma_assembly_2026_read();
end $$;
revoke all on function public.cgma_assembly_2026_write(text,jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_write(text,jsonb) to authenticated;



commit;
