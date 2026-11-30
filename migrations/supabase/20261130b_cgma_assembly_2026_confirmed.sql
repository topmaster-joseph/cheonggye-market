-- CGMA 2026 general assembly: date confirmed (2026-12-17 15:00-16:00), date survey retired,
-- structured agenda and itemised budget, publication approved by the chair (EKODI super admin) alone.
-- Follows 20261130_cgma_assembly_2026_proposal.sql. Additive data change; no table is dropped.
begin;

-- Chair = verified CGMA officer who is also an EKODI super administrator (회장·최고관리자).
create or replace function public.cgma_assembly_2026_context()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare person uuid; role_name text; w jsonb; is_chair boolean:=false;
begin
 if auth.uid() is null then return jsonb_build_object('role','anonymous'); end if;
 select li.person_id into person from public.login_identities li
 join public.people pe on pe.id=li.person_id and pe.status='active'
 where li.auth_user_id=auth.uid() and li.status='active';
 if person is null then return jsonb_build_object('role','unverified'); end if;
 select value into w from jsonb_array_elements(public.current_site_workspaces('cgma'))
 where value->>'source'='registry' and value->>'tenant_id'='c1b26bcc-05f8-4392-b665-ec5c44008e91'
 and value->>'status'='active' limit 1;
 role_name := case
 when w->>'role'='tenant_admin' and coalesce(private.has_tenant_admin_access('c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid),false) then 'officer'
 when w->>'role' in ('member','store_owner','store_staff') then 'member'
 else 'guest' end;
 if role_name='officer' then is_chair:=coalesce(private.is_platform_admin(),false); end if;
 return jsonb_build_object('role',role_name,'person',person,'chair',is_chair);
end $$;
revoke all on function public.cgma_assembly_2026_context() from public,anon,authenticated;

create or replace function public.cgma_assembly_2026_read()
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype;
begin
 select * into strict s from public.cgma_assembly_2026 where id=1;
 if c->>'role'='officer' then
  return jsonb_build_object('role','officer','chair',coalesce((c->>'chair')::boolean,false),'revision',s.revision,'draft',s.draft,'published',s.published,'attendance',s.attendance,'ownAttendance',s.attendance->(c->>'person'));
 end if;
 return jsonb_build_object('role',c->>'role','published',s.published,'attendance',s.attendance->(c->>'person'));
end $$;
revoke all on function public.cgma_assembly_2026_read() from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_read() to anon,authenticated;

create or replace function public.cgma_assembly_2026_write(p_action text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); role_name text:=c->>'role'; who text:=c->>'person';
 is_chair boolean:=coalesce((c->>'chair')::boolean,false);
 s public.cgma_assembly_2026%rowtype; rec jsonb; target text; item jsonb; agenda jsonb:='[]'::jsonb; lines jsonb:='[]'::jsonb;
 qty bigint; unit bigint; total bigint:=0; n integer; newpub jsonb;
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
  rec:=jsonb_build_object('choice',p->>'choice','role',role_name,'approved',role_name in ('officer','member'),'present',false,'paid',false,'revision',s.published->'revision');
  s.attendance:=jsonb_set(s.attendance,array[who],rec,true);
 else
  if role_name<>'officer' then raise exception 'officer_required';end if;
  if p->'revision' is distinct from to_jsonb(s.revision) then raise exception 'stale_revision';end if;
  if p_action='draft' then
   if p->>'date' is distinct from '2026-12-17' or coalesce(p->>'start','')<>'15:00' or coalesce(p->>'end','')<>'16:00' then raise exception 'date_confirmed';end if;
   if char_length(btrim(coalesce(p->>'venue',''))) not between 1 and 100 or jsonb_typeof(p->'venueConfirmed') is distinct from 'boolean' then raise exception 'invalid_venue';end if;
   if coalesce(p->>'gift','') not in ('청계패스','온누리상품권','청계패스 또는 온누리상품권') then raise exception 'invalid_gift';end if;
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
   s.draft:=s.draft||jsonb_build_object('date','2026-12-17','start','15:00','end','16:00','venue',btrim(p->>'venue'),'venueConfirmed',(p->>'venueConfirmed')::boolean,
     'gift',p->>'gift','count',n,'agenda',agenda,'budgetLines',lines,'budgetTotal',total);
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
       or jsonb_typeof(s.draft->'agenda'->0)<>'object' then raise exception 'plan_not_final';end if;
    newpub:=jsonb_build_object('title',s.draft->'title','theme',s.draft->'theme','year',s.draft->'year','edition',s.draft->'edition','date',s.draft->'date',
      'start',s.draft->'start','end',s.draft->'end','venue',s.draft->'venue','venueConfirmed',s.draft->'venueConfirmed','audience',s.draft->'audience',
      'count',s.draft->'count','gift',s.draft->'gift','giftAmount',10000,'meal',s.draft->'meal','agenda',s.draft->'agenda',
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
    if rec->>'role'<>'guest' or rec->>'approved'='true' then raise exception 'invalid_approval';end if;
    rec:=rec||'{"approved":true}'::jsonb;
   elsif p_action='checkin' then
    if (now() at time zone 'Asia/Seoul')::date < (s.published->>'date')::date then raise exception 'event_not_started';end if;
    if rec->>'approved'<>'true' or rec->>'present'='true' then raise exception 'invalid_checkin';end if;
    rec:=rec||'{"present":true}'::jsonb;
   else
    if rec->>'present'<>'true' or rec->>'paid'='true' or p->'amount' is distinct from '10000'::jsonb or coalesce(p->>'gift','') not in ('청계패스','온누리상품권') then raise exception 'invalid_gift';end if;
    rec:=rec||jsonb_build_object('paid',true,'paidAmount',10000,'paidGift',p->>'gift');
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

-- Confirmed plan as the working draft (not published: publication is the chair's action).
update public.cgma_assembly_2026 set survey_open=false, revision=revision+1, draft=draft||'{
 "title":"2026년 12월 제3회 청계면상인회 정기총회","theme":"함께 성장하는 상권, 함께 만들어가는 청계","year":2026,"edition":3,
 "date":"2026-12-17","start":"15:00","end":"16:00","venue":"비비큐 무안청계점","venueConfirmed":false,
 "audience":"정회원 및 상권 관계자","count":50,"gift":"청계패스 또는 온누리상품권","meal":"식사 제공 없음",
 "agenda":[
  {"time":"15:00~15:05","kind":"진행","title":"참석자 등록·개회 및 성원보고","detail":"참석자 명단 확인, 성원 보고, 개회 선언"},
  {"time":"15:05~15:10","kind":"진행","title":"회장 인사","detail":"2026년을 돌아보며 회원께 드리는 인사"},
  {"time":"15:10~15:20","kind":"보고","title":"2026년 사업 보고","detail":"상권 행사·상인 교육·홍보 등 2026년 주요 활동 결과 보고"},
  {"time":"15:20~15:30","kind":"심의·의결","title":"2026년 결산 및 감사 보고","detail":"수입·지출 결산과 감사 의견 보고 후 승인 의결"},
  {"time":"15:30~15:45","kind":"심의·의결","title":"2027년 사업계획(안) 및 예산(안)","detail":"2027년 중점 사업과 예산안 설명, 질의 후 의결"},
  {"time":"15:45~15:55","kind":"심의·의결","title":"기타 안건 및 회원 의견 수렴","detail":"임원 관련 안건(해당 시), 회원 제안 청취"},
  {"time":"15:55~16:00","kind":"진행","title":"폐회·기념촬영·참석 상품권 지급","detail":"실제 참석자에게 1인 1만원 상품권 지급"}
 ],
 "budgetLines":[
  {"item":"참석 상품권","basis":"청계패스 또는 온누리상품권, 실제 참석자 1인 1만원","qty":50,"unit":10000,"amount":500000},
  {"item":"다과·음료","basis":"식사 제공 없음, 1인 기준 다과·음료","qty":50,"unit":1600,"amount":80000},
  {"item":"회의 유인물 인쇄","basis":"안건·결산·사업계획 요약 인쇄","qty":50,"unit":1000,"amount":50000},
  {"item":"현수막 제작","basis":"총회 현수막 1식","qty":1,"unit":40000,"amount":40000},
  {"item":"예비비","basis":"진행 소모품 등","qty":1,"unit":30000,"amount":30000}
 ],
 "budgetTotal":700000}'::jsonb
where id=1 and published is null;

commit;
