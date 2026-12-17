-- 2026-12-09 회장 요청(총회 운영):
-- 1) 회의안건/순서: 안건마다 담당(owner, 40자) · 제목 아래 「진행 : …」(host, 60자). 작업본 저장·공개본에 함께 실린다.
--    기반: 20261202 cgma_assembly_2026_write (운영 DB prosrc md5 805eabe9… 와 동일 확인 후 이 세 곳만 바꿈)
-- (버그 수정) 이전 정의의 changed 배열에 문자열을 || 로 붙이는 식은 text[]||unknown 이 배열 리터럴로 해석돼 'malformed array literal' 로 실패 → array_append.
-- 2) 참석관리 출석을 본인/위임으로 구분: attendance_set 에 mode('self'|'proxy') 추가 → 참석 기록 presentMode.
--    기반: 20261209 attendance_set_roster (운영 DB 본문과 동일, 주석 1줄 차이)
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
end $$;;
revoke all on function public.cgma_assembly_2026_write(text,jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_write(text,jsonb) to authenticated;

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
revoke all on function public.cgma_assembly_2026_attendance_set(jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_attendance_set(jsonb) to authenticated;

-- 3) 중복 신청 합치기(2026-12-10 회장 요청): 같은 사람의 신청이 둘 이상(본인 신청 + 임원 대신 등록, 상호를 다르게 적은 신청)일 때
--    keep 하나만 남기고 drop 을 지운다. 확정·출석·기념품·출석방식은 어느 쪽이든 있던 쪽을 이어받고, 신청 시각은 더 이른 쪽(신청순 연번 유지).
--    store/name 을 주면 정회원 명단 표기로 맞춘다. 임원 전용, 감사 기록에는 바뀐 항목 이름만.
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
revoke all on function public.cgma_assembly_2026_attendance_merge(jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_attendance_merge(jsonb) to authenticated;
