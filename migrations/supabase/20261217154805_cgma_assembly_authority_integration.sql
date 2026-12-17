-- Final policy after the public RSVP, attendance, QR and role-priority migrations.
-- No role assignments, release changes, or attendance rewrites.
begin;
create or replace function private.cgma_assembly_mode()
returns text language sql stable security definer set search_path='' as $$
 select coalesce((select case when enabled then 'verified' when cutover_started then 'paused' else 'open' end
 from private.cgma_assembly_2026_roster_release where id=1),'paused')
$$;
revoke all on function private.cgma_assembly_mode() from public,anon,authenticated,service_role;

-- New applicants need their original independently approved account, frozen
-- subject and both receipts. Established roster members use the existing broker.
create or replace function private.cgma_assembly_subject_ok(who uuid,account_id uuid,shop_id uuid,applicant text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.login_identities i join public.people pe on pe.id=i.person_id
 join auth.users u on u.id=i.auth_user_id
 where i.person_id=who and i.auth_user_id=account_id and i.status='active' and pe.status='active'
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and not exists(select 1 from public.login_identities x where x.auth_user_id=account_id and x.status='active' and x.person_id<>who))
 and not exists(select 1 from private.cgma_assembly_2026_special_requests q
 where q.person_id=who and q.kind='same_day_member' and
 (q.status not in ('pending','completed') or q.store_id is null or q.joining_fee_confirmed_at is null
 or q.annual_fee_confirmed_at is null or (shop_id is not null and shop_id<>q.store_id)
 or not private.cgma_join_receipt_active(who,account_id)))
 and (not exists(select 1 from private.cgma_new_member_account_approvals a where a.person_id=who)
 or (private.cgma_join_receipt_active(who,account_id) and exists(
 select 1 from private.cgma_new_member_account_approvals a
 join public.stores st on st.name=a.verified_store and st.is_published
 and st.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid
 where a.person_id=who and a.verified_name is not null
 and (applicant is null or a.verified_name=btrim(applicant))
 and (shop_id is null or st.id=shop_id)
 and not exists(select 1 from private.cgma_assembly_2026_special_requests q
 where q.person_id=who and q.kind='same_day_member' and q.store_id is distinct from st.id))))
$$;
revoke all on function private.cgma_assembly_subject_ok(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;

create or replace function private.cgma_assembly_require_record(person_key text, rec jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 if private.cgma_assembly_mode()='open' then return; end if;
 if private.cgma_assembly_mode()<>'verified' or rec->>'rosterVerified' is distinct from 'true'
 or rec->>'verifiedAccount' is null or rec->>'storeId' is null or rec->>'name' is null
 or rec->>'choice' is distinct from '참석' then raise exception 'verified_rsvp_required';end if;
 if not private.cgma_assembly_subject_ok(person_key::uuid,(rec->>'verifiedAccount')::uuid,
  (rec->>'storeId')::uuid,rec->>'name') then raise exception 'membership_approval_required';end if;
end $$;
revoke all on function private.cgma_assembly_require_record(text,jsonb) from public,anon,authenticated,service_role;
create or replace function public.cgma_assembly_2026_context()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare person uuid; role_name text; w jsonb; is_chair boolean:=false;
begin
 if auth.uid() is null then return jsonb_build_object('role','anonymous'); end if;
 select li.person_id into person from public.login_identities li
 join public.people pe on pe.id=li.person_id and pe.status='active'
 where li.auth_user_id=auth.uid() and li.status='active';
 if person is null then return jsonb_build_object('role','unverified'); end if;
 if private.cgma_assembly_mode()<>'open' then
  if public.cgma_deliberation_session_context()->>'personId' is distinct from person::text then
   return jsonb_build_object('role','unverified');end if;
  if private.cgma_assembly_document_officer() and public.cgma_deliberation_office_context()->>'officeKey' in ('chair','secretary') then
   return jsonb_build_object('role','officer','person',person,'chair',private.cgma_assembly_document_chair() and public.cgma_deliberation_office_context()->>'officeKey'='chair');
  end if;
  return jsonb_build_object('role',case when private.cgma_assembly_subject_ok(person,auth.uid(),null,null)
   and exists(select 1 from jsonb_array_elements(public.current_site_workspaces('cgma')) ww
   where ww->>'tenant_id'='c1b26bcc-05f8-4392-b665-ec5c44008e91' and ww->>'source'='registry' and ww->>'status'='active'
   and ww->>'role' in ('store_owner','member','store_staff')) then 'member' else 'guest' end,'person',person,'chair',false);
 end if;
 -- 상인회 관리자 권한은 작업공간 목록(같은 단체를 한 줄로 합침)과 무관하게 직접 확인한다.
 if coalesce(private.has_tenant_admin_access('c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid),false) then
  role_name:='officer';
 else
  select value into w from jsonb_array_elements(public.current_site_workspaces('cgma'))
  where value->>'source'='registry' and value->>'tenant_id'='c1b26bcc-05f8-4392-b665-ec5c44008e91'
  and value->>'status'='active'
  order by case value->>'role' when 'tenant_admin' then 0 when 'store_owner' then 1 when 'member' then 2 when 'store_staff' then 3 else 9 end
  limit 1;
  role_name := case when w->>'role' in ('tenant_admin','member','store_owner','store_staff') then 'member' else 'guest' end;
 end if;
 if role_name='officer' then is_chair:=coalesce(private.is_platform_admin(),false); end if;
 return jsonb_build_object('role',role_name,'person',person,'chair',is_chair);
end $$;
create or replace function public.cgma_assembly_2026_read()
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; result jsonb; masked jsonb; roster jsonb; own jsonb; reports boolean:=false;
begin
 select * into strict s from public.cgma_assembly_2026 where id=1;
 if private.cgma_assembly_mode()='open' then
 roster:=case when s.published is null then '[]'::jsonb else public.cgma_assembly_2026_roster(s, c->>'role'='officer') end;
 if c->>'role'='officer' then
  return jsonb_build_object('role','officer','chair',coalesce((c->>'chair')::boolean,false),'revision',s.revision,'draft',s.draft,'published',s.published,'attendance',s.attendance,'ownAttendance',(s.attendance->(c->>'person'))-'verifiedAccount','roster',roster,'attendingCount',jsonb_array_length(roster));
 end if;
 if c->>'role'='member' then
  -- 상인회 정회원: 모든 탭과 참석자 명단(연번·상호·이름)
  return jsonb_build_object('role','member','published',s.published,'attendance',(s.attendance->(c->>'person'))-'verifiedAccount','roster',roster,'attendingCount',jsonb_array_length(roster));
 end if;
 own:=case when c->>'person' is null then null else (s.attendance->(c->>'person'))-'verifiedAccount' end;
 -- 로그인해 이번 총회에 참석 신청한 분: 경과보고·예산 세부도 함께(명단은 제외)
 reports:=s.published is not null and own is not null and own->>'choice'='참석' and own->'revision' is not distinct from s.published->'revision';
 -- 누구나(비로그인·관계자): 총회 개요·회의안건·참가신청만. 경과보고·예산 세부와 명단은 제외.
 return jsonb_build_object('role',c->>'role','reportsVisible',reports,
   'published',case when s.published is null then null when reports then s.published else s.published-'progress'-'budgetLines'-'budgetTotal' end,
   'attendance',own,'attendingCount',jsonb_array_length(roster));

 end if;
 own:=s.attendance->(c->>'person');
 if own->>'verifiedAccount' is distinct from auth.uid()::text then own:=null;end if;
 if c->>'role'='officer' and private.cgma_assembly_document_officer() then
  select coalesce(jsonb_object_agg(r.key,case when r.value?'phone' then (r.value-'verifiedAccount')||jsonb_build_object('phone',left(r.value->>'phone',3)||'****'||right(r.value->>'phone',4)) else r.value-'verifiedAccount' end),'{}'::jsonb) into masked from jsonb_each(s.attendance) r;
  result:=jsonb_build_object('role','officer','chair',coalesce((c->>'chair')::boolean,false) and private.cgma_assembly_document_chair(),'revision',s.revision,'draft',s.draft,'published',s.published,'attendance',masked,'ownAttendance',own-'verifiedAccount');
 else
  result:=jsonb_build_object('role',case when c->>'role'='officer' then 'guest' else c->>'role' end,'published',case when s.published is null then null else (select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) from jsonb_each(s.published) p(k,v) where k in ('title','year','edition','date','start','end','venue','venueConfirmed','gift','meal','revision')) end,'attendance',own-'verifiedAccount');
 end if;
 if coalesce((select enabled from private.cgma_assembly_2026_roster_release where id=1),false) then result:=result||'{"rosterParticipationVersion":1}'::jsonb;
 elsif coalesce((select cutover_started from private.cgma_assembly_2026_roster_release where id=1),true) then result:=result||'{"rosterParticipationPaused":true}'::jsonb;end if;
 result:=result||jsonb_build_object('materialsReleaseVersion',2,'materialsDue',private.cgma_assembly_materials_ready(clock_timestamp()),'materialsAvailable',s.published is not null and private.cgma_assembly_materials_ready(clock_timestamp()) and exists(select 1 from private.cgma_assembly_materials_release m where m.id=1 and m.published_revision=(s.published->>'revision')::bigint));
 return result;
end $$;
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
   if private.cgma_assembly_mode()<>'open' then raise exception 'verified_rsvp_required';end if;
  if s.published is null or coalesce(p->>'choice','') not in ('참석','불참') then raise exception 'rsvp_unavailable';end if;
  if p->'publishedRevision' is distinct from s.published->'revision' then raise exception 'stale_revision';end if;
  rec:=coalesce(s.attendance->who,'{}'::jsonb);
  if rec->>'present'='true' or rec->>'paid'='true' then raise exception 'attendance_locked';end if;
  -- 참석 신청은 명단 표기를 위해 상호·이름을 받는다(불참 응답은 선택). 신청 시각은 첫 신청 기준으로 유지(신청순 연번).
  -- (이전 화면 호환: 상호·이름이 없으면 기존 값 또는 회원 표시 이름으로 명단에 표기. 새 화면은 참석 시 둘 다 입력받는다.)
  if char_length(coalesce(p->>'store',''))>60 or char_length(coalesce(p->>'name',''))>30 or coalesce(p->>'store','') ~ '[<>]' or coalesce(p->>'name','') ~ '[<>]' then raise exception 'invalid_store_or_name';end if;
  rec:=jsonb_build_object('choice',p->>'choice','role',role_name,'approved',role_name in ('officer','member'),'present',false,'paid',false,'revision',s.published->'revision',
    'store',left(btrim(coalesce(nullif(btrim(p->>'store'),''),rec->>'store','')),60),'name',left(btrim(coalesce(nullif(btrim(p->>'name'),''),rec->>'name','')),30),'at',coalesce(rec->>'at',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')));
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
       or char_length(coalesce(item->>'detail',''))>400 or char_length(coalesce(item->>'owner',''))>40 or coalesce(item->>'owner','') ~ '[<>]' then raise exception 'invalid_agenda';end if;
    agenda:=agenda||jsonb_build_array(jsonb_build_object('time',btrim(coalesce(item->>'time','')),'kind',item->>'kind','title',btrim(item->>'title'),'detail',btrim(coalesce(item->>'detail','')),'owner',btrim(coalesce(item->>'owner',''))));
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
   -- 진행자(사회자) 표기: 회의안건 제목 아래 「진행 : …」. 보내지 않으면 기존 값 유지.
   if char_length(coalesce(p->>'host',''))>60 or coalesce(p->>'host','') ~ '[<>]' then raise exception 'invalid_agenda';end if;
   s.draft:=s.draft||jsonb_build_object('host',btrim(coalesce(p->>'host',s.draft->>'host','')))||jsonb_build_object('date','2026-12-17','start','15:00','end','16:00','venue',btrim(p->>'venue'),'venueConfirmed',(p->>'venueConfirmed')::boolean,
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
      'count',s.draft->'count','gift',s.draft->'gift','meal',s.draft->'meal','agenda',s.draft->'agenda','progress',s.draft->'progress','host',s.draft->'host',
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
     if private.cgma_assembly_mode()<>'open' then raise exception 'verified_rsvp_required';end if;
    if rec->>'role' not in ('guest','public') or rec->>'approved'='true' then raise exception 'invalid_approval';end if;
    rec:=rec||'{"approved":true}'::jsonb;
   elsif p_action='checkin' then
     perform private.cgma_assembly_require_record(target,rec);
    if (now() at time zone 'Asia/Seoul')::date < (s.published->>'date')::date then raise exception 'event_not_started';end if;
    if rec->>'approved'<>'true' or rec->>'present'='true' then raise exception 'invalid_checkin';end if;
    rec:=rec||'{"present":true}'::jsonb;
   else
    perform private.cgma_assembly_require_record(target,rec);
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
create or replace function public.cgma_assembly_2026_public_rsvp(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
-- 누구나 참가 신청(로그인 없이): 상호·이름만 받는다. 같은 상호·이름 중복, 분당 10건, 총 200건 초과는 거절.
-- 임원이 「관계자 참석 확인」으로 확정한다. 취소·변경은 상인회로 문의.
declare s public.cgma_assembly_2026%rowtype; store text; nm text; k text; recent integer; total integer; pos integer;
begin
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>2000 then raise exception 'invalid_payload';end if;
 store:=btrim(coalesce(p->>'store','')); nm:=btrim(coalesce(p->>'name',''));
 if char_length(store) not between 1 and 60 or char_length(nm) not between 1 and 30 or store ~ '[<>]' or nm ~ '[<>]' then raise exception 'store_and_name_required';end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if private.cgma_assembly_mode()<>'open' then raise exception 'verified_rsvp_required';end if;
 if s.published is null then raise exception 'rsvp_unavailable';end if;
 if (now() at time zone 'Asia/Seoul')::date > (s.published->>'date')::date then raise exception 'rsvp_closed';end if;
 k:='public:'||md5(lower(regexp_replace(store,'\s','','g'))||'|'||lower(regexp_replace(nm,'\s','','g')));
 if s.attendance ? k then raise exception 'already_registered';end if;
 select count(*) filter (where r.value->>'role'='public'), count(*) filter (where r.value->>'role'='public' and (r.value->>'at')::timestamptz > now()-interval '1 minute')
   into total, recent from jsonb_each(s.attendance) r;
 if total>=200 or recent>=10 then raise exception 'rsvp_busy';end if;
 s.attendance:=jsonb_set(s.attendance,array[k],jsonb_build_object('choice','참석','role','public','approved',false,'present',false,'paid',false,
   'revision',s.published->'revision','store',left(store,60),'name',left(nm,30),'at',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')),true);
 update public.cgma_assembly_2026 set revision=s.revision+1,attendance=s.attendance where id=1;
 select (x->>'no')::integer into pos from jsonb_array_elements(public.cgma_assembly_2026_roster(s,true)) x where x->>'person'=k;
 return jsonb_build_object('ok',true,'no',pos,'store',left(store,60),'name',left(nm,30));
end $$;
create or replace function public.cgma_assembly_2026_attendance_add(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; k text; store text; nm text; dup text;
begin
 if c->>'role' is distinct from 'officer' or c->>'person' is null then raise exception 'officer_required'; end if;
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>1000 then raise exception 'invalid_payload'; end if;
 store:=btrim(coalesce(p->>'store','')); nm:=btrim(coalesce(p->>'name',''));
 if char_length(nm)=0 or char_length(nm)>30 or char_length(store)>60 then raise exception 'invalid_payload'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if private.cgma_assembly_mode()<>'open' then raise exception 'verified_rsvp_required';end if;
 if s.published is null then raise exception 'not_published'; end if;
 if p->'revision' is distinct from to_jsonb(s.revision) then raise exception 'stale_revision'; end if;
 -- 같은 상호·이름으로 이미 참석 신청한 기록(본인·비로그인·대신 등록)이 있으면 막는다.
 select r.key into dup from jsonb_each(coalesce(s.attendance,'{}'::jsonb)) r
  where r.value->>'choice'='참석' and r.value->'revision' is not distinct from s.published->'revision'
   and lower(regexp_replace(coalesce(r.value->>'store',''),'\s','','g'))=lower(regexp_replace(store,'\s','','g'))
   and lower(regexp_replace(coalesce(r.value->>'name',''),'\s','','g'))=lower(regexp_replace(nm,'\s','','g')) limit 1;
 if dup is not null then raise exception 'already_registered'; end if;
 k:='proxy:'||md5(lower(regexp_replace(store,'\s','','g'))||'|'||lower(regexp_replace(nm,'\s','','g')));
 s.attendance:=jsonb_set(coalesce(s.attendance,'{}'::jsonb),array[k],jsonb_build_object('choice','참석','role','proxy','approved',true,'present',false,'paid',false,
   'revision',s.published->'revision','store',left(store,60),'name',left(nm,30),'by',c->>'person','at',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')),true);
 update public.cgma_assembly_2026 set revision=s.revision+1,attendance=s.attendance where id=1;
 insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
 values (auth.uid(),'site_admin','cgma_assembly_2026','1','attendance_add',jsonb_build_object('revision',s.revision+1,'role','proxy'));
 return public.cgma_assembly_2026_read();
end $$;
create or replace function public.cgma_assembly_2026_attendance_merge(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); is_chair boolean:=coalesce((c->>'chair')::boolean,false);
 s public.cgma_assembly_2026%rowtype; k text; d text; rk jsonb; rd jsonb; v_store text; v_name text; v_at text;
begin
 if c->>'role' is distinct from 'officer' or c->>'person' is null then raise exception 'officer_required'; end if;
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>2000 then raise exception 'invalid_payload'; end if;
 k:=p->>'keep'; d:=p->>'drop';
 if k is null or d is null or k=d then raise exception 'invalid_payload'; end if;
 v_store:=case when p ? 'store' then btrim(coalesce(p->>'store','')) end;
 v_name:=case when p ? 'name' then btrim(coalesce(p->>'name','')) end;
 if (v_store is not null and (char_length(v_store)>60 or v_store ~ '[<>]')) or (v_name is not null and (char_length(v_name) not between 1 and 40 or v_name ~ '[<>]')) then raise exception 'invalid_payload'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if private.cgma_assembly_mode()<>'open' then raise exception 'verified_rsvp_required';end if;
 if p->'revision' is distinct from to_jsonb(s.revision) then raise exception 'stale_revision'; end if;
 rk:=s.attendance->k; rd:=s.attendance->d;
 if s.published is null or rk is null or rd is null or rk->>'choice'<>'참석' or rd->>'choice'<>'참석'
    or rk->'revision' is distinct from s.published->'revision' or rd->'revision' is distinct from s.published->'revision' then raise exception 'attendance_unavailable'; end if;
 v_at:=case when rk->>'at' is null then rd->>'at' when rd->>'at' is null then rk->>'at' else least(rk->>'at',rd->>'at') end;
 rk:=rk||jsonb_build_object('approved',coalesce((rk->>'approved')::boolean,false) or coalesce((rd->>'approved')::boolean,false),
   'present',coalesce((rk->>'present')::boolean,false) or coalesce((rd->>'present')::boolean,false),
   'paid',coalesce((rk->>'paid')::boolean,false) or coalesce((rd->>'paid')::boolean,false));
 if rk->>'presentMode' is null and rd->>'presentMode' is not null then rk:=rk||jsonb_build_object('presentMode',rd->>'presentMode'); end if;
 if rk->>'paidGift' is null and rd->>'paidGift' is not null then rk:=rk||jsonb_build_object('paidGift',rd->>'paidGift'); end if;
 if v_at is not null then rk:=rk||jsonb_build_object('at',v_at); end if;
 if v_store is not null then rk:=rk||jsonb_build_object('store',v_store); end if;
 if v_name is not null then rk:=rk||jsonb_build_object('name',v_name); end if;
 s.attendance:=jsonb_set(s.attendance-d,array[k],rk,false);
 update public.cgma_assembly_2026 set revision=s.revision+1,attendance=s.attendance where id=1;
 insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
 values (auth.uid(),'site_admin','cgma_assembly_2026','1','attendance_merge',jsonb_build_object('revision',s.revision+1,'merged',1,'renamed',v_name is not null,'chair',is_chair));
 return public.cgma_assembly_2026_read();
end $$;
create or replace function public.cgma_assembly_2026_attendance_set(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); is_chair boolean:=coalesce((c->>'chair')::boolean,false);
 s public.cgma_assembly_2026%rowtype; rec jsonb; target text; st text; v_store text; v_name text; v_mode text; changed text[]:='{}';
begin
 if c->>'role' is distinct from 'officer' or c->>'person' is null then raise exception 'officer_required'; end if;
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>2000 then raise exception 'invalid_payload'; end if;
 st:=p->>'status'; target:=p->>'person'; v_mode:=p->>'mode';
 v_store:=case when p ? 'store' then btrim(coalesce(p->>'store','')) end;
 v_name:=case when p ? 'name' then btrim(coalesce(p->>'name','')) end;
 if target is null or (st is null and v_store is null and v_name is null and v_mode is null) then raise exception 'invalid_payload'; end if;
 if st is not null and st not in ('pending','confirmed','present','gift') then raise exception 'invalid_payload'; end if;
 if v_mode is not null and v_mode not in ('self','proxy') then raise exception 'invalid_payload'; end if;
 if v_mode is not null and st is not null and st not in ('present','gift') then raise exception 'invalid_payload'; end if;
 if (v_store is not null and char_length(v_store)>60) or (v_name is not null and (char_length(v_name)=0 or char_length(v_name)>40)) then raise exception 'invalid_payload'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if p->'revision' is distinct from to_jsonb(s.revision) then raise exception 'stale_revision'; end if;
 rec:=s.attendance->target;
 if private.cgma_assembly_mode()<>'open' then
  perform private.cgma_assembly_require_record(target,rec);
  if p ? 'store' or p ? 'name' then raise exception 'verified_identity_locked';end if;
  if st='gift' and rec->>'present' is distinct from 'true' then raise exception 'invalid_gift';end if;
 end if;
 if s.published is null or rec is null or rec->>'choice'<>'참석' or rec->'revision' is distinct from s.published->'revision' then raise exception 'attendance_unavailable'; end if;
 if st is not null then
  if st in ('present','gift') and (now() at time zone 'Asia/Seoul')::date < (s.published->>'date')::date then raise exception 'event_not_started'; end if;
  rec:=(rec-'paidGift')||jsonb_build_object('approved',st<>'pending','present',st in ('present','gift'),'paid',st='gift');
  if st='gift' then rec:=rec||'{"paidGift":"쓰레기봉투 50L 1묶음"}'::jsonb; end if;
  -- 출석 방식: 본인(self)·위임(proxy). 출석을 취소하면 함께 지운다.
  if st in ('present','gift') then rec:=rec||jsonb_build_object('presentMode',coalesce(v_mode,rec->>'presentMode','self'));
  else rec:=rec-'presentMode'; end if;
  changed:=array_append(changed,'status');
 elsif v_mode is not null then
  if rec->>'present' is distinct from 'true' then raise exception 'invalid_payload'; end if;
  rec:=rec||jsonb_build_object('presentMode',v_mode);
 end if;
 if v_mode is not null then changed:=array_append(changed,'mode'); end if;
 if v_store is not null then rec:=rec||jsonb_build_object('store',v_store); changed:=array_append(changed,'store'); end if;
 if v_name is not null then rec:=rec||jsonb_build_object('name',v_name); changed:=array_append(changed,'name'); end if;
 s.attendance:=jsonb_set(s.attendance,array[target],rec,false);
 update public.cgma_assembly_2026 set revision=s.revision+1,attendance=s.attendance where id=1;
 -- 참석자 개인정보(상호·이름 값)는 감사 기록에 남기지 않고, 바뀐 항목 이름만 남긴다.
 insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
 values (auth.uid(),'site_admin','cgma_assembly_2026','1','attendance_set',jsonb_build_object('revision',s.revision+1,'status',st,'mode',v_mode,'fields',to_jsonb(changed),'chair',is_chair));
 return public.cgma_assembly_2026_read();
end $$;
create or replace function public.cgma_assembly_2026_checkin(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); who text:=c->>'person';
 s public.cgma_assembly_2026%rowtype; store text; nm text; v_mode text; dry boolean; target text; rec jsonb;
 nstore text; nname text; hits integer; recent integer; result text; pos integer; now_txt text;
begin
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>2000 then raise exception 'invalid_payload'; end if;
 store:=btrim(coalesce(p->>'store','')); nm:=btrim(coalesce(p->>'name','')); v_mode:=coalesce(p->>'mode','self');
 dry:=coalesce((p->>'dryRun')::boolean,false);
 if v_mode not in ('self','proxy') then raise exception 'invalid_payload'; end if;
 if char_length(store) not between 1 and 60 or char_length(nm) not between 1 and 30 or store ~ '[<>]' or nm ~ '[<>]' then raise exception 'store_and_name_required'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if s.published is null then raise exception 'checkin_unavailable'; end if;
 if coalesce(p->>'code','')='' or p->>'code' is distinct from s.preparation->>'checkinCode' then raise exception 'invalid_code'; end if;
 nstore:=lower(regexp_replace(store,'\s','','g')); nname:=lower(regexp_replace(nm,'\s','','g'));
 -- 1) 로그인한 회원 본인의 참가신청
 if who is not null and s.attendance ? who and s.attendance->who->>'choice'='참석'
    and s.attendance->who->'revision' is not distinct from s.published->'revision' then target:=who; end if;
 if private.cgma_assembly_mode()<>'open' then
  if target is null or v_mode<>'self' or s.attendance->target->>'verifiedAccount' is distinct from auth.uid()::text
    then raise exception 'verified_rsvp_required';end if;
  perform private.cgma_assembly_require_record(target,s.attendance->target);
 end if;
 -- 2) 상호+성명이 같은 참가신청(가장 먼저 신청한 것)
 if target is null then
  select r.key into target from jsonb_each(s.attendance) r
   where r.value->>'choice'='참석' and r.value->'revision' is not distinct from s.published->'revision'
     and lower(regexp_replace(coalesce(r.value->>'store',''),'\s','','g'))=nstore
     and lower(regexp_replace(coalesce(r.value->>'name',''),'\s','','g'))=nname
   order by r.value->>'at' nulls last limit 1;
 end if;
 -- 3) 상호를 다르게 적었더라도 같은 성명의 신청이 딱 하나면 그 신청
 if target is null then
  select count(*), min(r.key) into hits, target from jsonb_each(s.attendance) r
   where r.value->>'choice'='참석' and r.value->'revision' is not distinct from s.published->'revision'
     and lower(regexp_replace(coalesce(r.value->>'name',''),'\s','','g'))=nname;
  if hits<>1 then target:=null; end if;
 end if;
 if dry then
  return jsonb_build_object('ok',true,'dryRun',true,'matched',target is not null,
   'present',coalesce(s.attendance->target->>'present','false')='true',
   'eventDay',(now() at time zone 'Asia/Seoul')::date=(s.published->>'date')::date);
 end if;
 if (now() at time zone 'Asia/Seoul')::date < (s.published->>'date')::date then raise exception 'event_not_started'; end if;
 if (now() at time zone 'Asia/Seoul')::date > (s.published->>'date')::date then raise exception 'checkin_closed'; end if;
 select count(*) into recent from jsonb_each(s.attendance) r where (r.value->>'checkinAt')::timestamptz > now()-interval '1 minute';
 if recent>=30 then raise exception 'checkin_busy'; end if;
 now_txt:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
 if target is not null then
  rec:=s.attendance->target;
  if rec->>'present'='true' then
   result:='already';
  else
   rec:=rec||jsonb_build_object('approved',true,'present',true,'presentMode',v_mode,'checkin','qr','checkinAt',now_txt);
   result:='checked';
  end if;
 else
  -- 명단에 없는 현장 참석자: 공개 참가신청과 같은 형식의 열쇠로 등록하고 바로 출석
  target:='public:'||md5(nstore||'|'||nname);
  rec:=jsonb_build_object('choice','참석','role','public','approved',true,'present',true,'paid',false,'presentMode',v_mode,
   'revision',s.published->'revision','store',left(store,60),'name',left(nm,30),'at',now_txt,'checkin','qr','checkinAt',now_txt,'walkin',true);
  result:='walkin';
 end if;
 if result<>'already' then
  s.attendance:=jsonb_set(s.attendance,array[target],rec,true);
  -- 감사 기록 표(cgma_admin_audit)는 관리자 행위만 받는다(actor_kind 제한). 참석자 본인 체크는 출석 기록의 checkin='qr'·checkinAt 으로 남긴다.
  update public.cgma_assembly_2026 set revision=s.revision+1,attendance=s.attendance where id=1;
 end if;
 select (x->>'no')::integer into pos from jsonb_array_elements(public.cgma_assembly_2026_roster(s,true)) x where x->>'person'=target;
 return jsonb_build_object('ok',true,'status',result,'no',pos,'store',coalesce(rec->>'store',store),'name',coalesce(rec->>'name',nm),'mode',coalesce(rec->>'presentMode',v_mode));
end $$;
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
 if rec?'verifiedAccount' and rec->>'verifiedAccount' is distinct from p_user::text then raise exception 'verified_identity_locked';end if;
 if rec->>'present'='true' or rec->>'paid'='true' then raise exception 'attendance_locked';end if;
 if p_choice='참석' then
   if exists(select 1 from private.cgma_assembly_2026_special_requests q where q.person_id=p_person and q.kind='same_day_member' and (q.status='withdrawn' or q.joining_fee_confirmed_at is null or q.annual_fee_confirmed_at is null)) then raise exception 'membership_fees_unconfirmed';end if;
   if exists(select 1 from private.cgma_assembly_2026_special_requests q where q.person_id=p_person and q.kind='same_day_member') and not private.cgma_new_member_account_reviewed(p_person) then raise exception 'membership_approval_required';end if;
   if p_verified_at is null or p_verified_at<clock_timestamp()-interval '20 seconds' or p_verified_at>clock_timestamp()+interval '2 seconds' then raise exception 'roster_verification_stale';end if;
   select name into shop from public.stores where id=p_store and tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and is_published=true;
   if not private.cgma_assembly_subject_ok(p_person,p_user,p_store,p_name) then raise exception 'membership_approval_required';end if;
   if shop is null then raise exception 'store_not_eligible';end if;
   if char_length(btrim(coalesce(p_name,''))) not between 1 and 100 or coalesce(p_phone,'') !~ '^0[0-9]{8,10}$' then raise exception 'invalid_contact';end if;
   -- Both this action and the existing publication/check-in actions lock the same
   -- singleton assembly row, so the test and write cannot interleave with another RSVP.
   if exists(select 1 from jsonb_each(s.attendance) r where r.key<>p_person::text and r.value->>'choice'='참석' and r.value->>'storeId'=p_store::text) then raise exception 'store_already_registered';end if;
   rec:=jsonb_build_object('choice','참석','role','member','approved',true,'present',false,'paid',false,'revision',s.published->'revision',
    'storeId',p_store,'store',shop,'name',btrim(p_name),'phone',p_phone,'participationType','self','rosterVerified',true,'verifiedAccount',p_user);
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
 if private.cgma_assembly_mode()='paused' or not private.cgma_assembly_subject_ok(p_person,p_user,null,null) then raise exception 'verification_required';end if;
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
commit;
