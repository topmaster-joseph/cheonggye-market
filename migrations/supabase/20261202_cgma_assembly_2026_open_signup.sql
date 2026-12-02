-- 2026-12-02 CGMA #10460 정기총회: 누구나 개요·회의안건 열람과 참가신청, 정회원은 전체 열람, 참석자 명단(신청순 연번·상호·이름)
-- 기반: 20261130c 의 write() (운영 DB 정의와 동일 확인) — rsvp에 상호·이름·신청시각, 비로그인 신청 승인 허용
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
    if rec->>'role' not in ('guest','public') or rec->>'approved'='true' then raise exception 'invalid_approval';end if;
    rec:=rec||'{"approved":true}'::jsonb;
   elsif p_action='checkin' then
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

create or replace function public.cgma_assembly_2026_roster(s public.cgma_assembly_2026, full_detail boolean)
returns jsonb language sql stable security definer set search_path='' as $$
 -- 참석 신청을 신청 시각 순으로 정렬해 연번을 붙인다. 회원 화면은 연번·상호·이름만, 임원 화면은 관리 정보 포함.
 select coalesce(jsonb_agg(case when full_detail then
   jsonb_build_object('no',x.no,'store',x.store,'name',x.name,'person',x.key,'role',x.role,'approved',x.approved,'present',x.present,'paid',x.paid)
  else jsonb_build_object('no',x.no,'store',x.store,'name',x.name) end order by x.no),'[]'::jsonb)
 from (
  select row_number() over (order by r.value->>'at' nulls first, r.key) as no, r.key,
   coalesce(nullif(r.value->>'store',''),'') as store,
   coalesce(nullif(r.value->>'name',''),pe.display_name,'') as name,
   r.value->>'role' as role, coalesce((r.value->>'approved')::boolean,false) as approved,
   coalesce((r.value->>'present')::boolean,false) as present, coalesce((r.value->>'paid')::boolean,false) as paid
  from jsonb_each(coalesce(s.attendance,'{}'::jsonb)) r
  left join public.people pe on pe.id = case when r.key ~ '^[0-9a-f-]{36}$' then r.key::uuid end
  where r.value->>'choice'='참석' and r.value->'revision' is not distinct from s.published->'revision'
 ) x
$$;
revoke all on function public.cgma_assembly_2026_roster(public.cgma_assembly_2026, boolean) from public,anon,authenticated;

create or replace function public.cgma_assembly_2026_read()
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; roster jsonb;
begin
 select * into strict s from public.cgma_assembly_2026 where id=1;
 roster:=case when s.published is null then '[]'::jsonb else public.cgma_assembly_2026_roster(s, c->>'role'='officer') end;
 if c->>'role'='officer' then
  return jsonb_build_object('role','officer','chair',coalesce((c->>'chair')::boolean,false),'revision',s.revision,'draft',s.draft,'published',s.published,'attendance',s.attendance,'ownAttendance',s.attendance->(c->>'person'),'roster',roster,'attendingCount',jsonb_array_length(roster));
 end if;
 if c->>'role'='member' then
  -- 상인회 정회원: 모든 탭과 참석자 명단(연번·상호·이름)
  return jsonb_build_object('role','member','published',s.published,'attendance',s.attendance->(c->>'person'),'roster',roster,'attendingCount',jsonb_array_length(roster));
 end if;
 -- 누구나(비로그인·관계자): 총회 개요·회의안건·참가신청만. 경과보고·예산 세부와 명단은 제외.
 return jsonb_build_object('role',c->>'role','published',case when s.published is null then null else s.published-'progress'-'budgetLines'-'budgetTotal' end,
   'attendance',case when c->>'person' is null then null else s.attendance->(c->>'person') end,'attendingCount',jsonb_array_length(roster));
end $$;
revoke all on function public.cgma_assembly_2026_read() from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_read() to anon,authenticated;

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
revoke all on function public.cgma_assembly_2026_public_rsvp(jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_public_rsvp(jsonb) to anon,authenticated;
