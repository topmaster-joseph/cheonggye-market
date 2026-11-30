-- CGMA #10460: proposed additive migration; apply only through approved staging/production gates.
begin;
create table if not exists public.cgma_assembly_2026 (
  id integer primary key check(id=1),
  revision bigint not null default 1,
  draft jsonb not null,
  draft_editor uuid,
  published jsonb,
  opinions jsonb not null default '[]',
  attendance jsonb not null default '{}'
);
alter table public.cgma_assembly_2026 add column if not exists preparation jsonb not null default '{"bylaws":{"done":false,"owner":"","due":""},"dateVenue":{"done":false,"owner":"","due":""},"budget":{"done":false,"owner":"","due":""},"reports":{"done":false,"owner":"","due":""},"notice":{"done":false,"owner":"","due":""},"finalCheck":{"done":false,"owner":"","due":""}}'::jsonb;
alter table public.cgma_assembly_2026 add column if not exists documents jsonb not null default '{}'::jsonb;
alter table public.cgma_assembly_2026 add column if not exists survey_open boolean not null default false;
alter table public.cgma_assembly_2026 add column if not exists survey_votes jsonb not null default '{}'::jsonb;
alter table public.cgma_assembly_2026 enable row level security;
revoke all on public.cgma_assembly_2026 from public, anon, authenticated;
insert into public.cgma_assembly_2026(id,draft) values(1,'{"title":"2026년 12월 제3회 청계면상인회 정기총회","year":2026,"edition":3,"date":"","venue":"비비큐 무안청계점","venueConfirmed":false,"gift":"","count":50,"budget":{"banner":40000,"materials":50000,"refreshments":80000,"misc":30000},"start":"15:00","end":"16:00","audience":"정회원 및 상권 관계자","agenda":["참석자 등록 및 출석 확인","성원보고·개회·회장 인사","2026 사업·감사·회계 결산 심의","조직·임원 안건(해당 시)","2027 사업계획·예산 심의·의결","기타 안건·회원 의견수렴","폐회·촬영·상품권 지급"]}'::jsonb) on conflict(id) do nothing;

-- Central verified identity only; no email matching or client-supplied role.
create or replace function public.cgma_assembly_2026_context()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare person uuid; role_name text; w jsonb;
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
 return jsonb_build_object('role',role_name,'person',person);
end $$;
revoke all on function public.cgma_assembly_2026_context() from public,anon,authenticated;

create or replace function public.cgma_assembly_2026_read()
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; mine jsonb;
begin
 select * into strict s from public.cgma_assembly_2026 where id=1;
 if c->>'role'='officer' then
 return jsonb_build_object('role','officer','revision',s.revision,'draft',s.draft,'published',s.published,'opinions',s.opinions,'attendance',s.attendance,'ownAttendance',s.attendance->(c->>'person'),'preparation',s.preparation,'documents',s.documents,'survey',jsonb_build_object('open',s.survey_open,'own',s.survey_votes->>(c->>'person'),'counts',jsonb_build_object('2026-12-16',(select count(*) from jsonb_each_text(s.survey_votes) v where v.value='2026-12-16'),'2026-12-17',(select count(*) from jsonb_each_text(s.survey_votes) v where v.value='2026-12-17')))); end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',o->'id','topic',o->'topic','text',o->'text','status',coalesce(o->'publicStatus','"접수"'::jsonb),'reply',coalesce(o->'publicReply','""'::jsonb),'reflectedRevision',o->'publicReflectedRevision')),'[]'::jsonb)
 into mine from jsonb_array_elements(s.opinions) o where o->>'author'=c->>'person' and o->>'source'='member';
 return jsonb_build_object('role',c->>'role','published',s.published,'opinions',mine,'survey',case when c->>'role'='member' then jsonb_build_object('open',s.survey_open,'own',s.survey_votes->>(c->>'person')) else null end,'attendance',s.attendance->(c->>'person'),'materials',case when c->>'role'='member' and s.published is not null then s.documents->'materials'->'approved' else null end,'minutes',case when c->>'role'='member' and s.published is not null then s.documents->'minutes'->'approved' else null end);
end $$;
revoke all on function public.cgma_assembly_2026_read() from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_read() to anon,authenticated;

create or replace function public.cgma_assembly_2026_write(p_action text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); role_name text:=c->>'role'; who text:=c->>'person';
 s public.cgma_assembly_2026%rowtype; d jsonb; rec jsonb; o jsonb; n integer; idx integer; target text; amount integer; item text; newpub jsonb; prev jsonb; linked jsonb; doc jsonb; doc_key text; due_value text;
begin
 if role_name not in ('officer','member','guest') or who is null then raise exception 'login_or_identity_required'; end if;
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>16000 then raise exception 'invalid_payload'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if p_action='rsvp' then
  if role_name not in ('officer','member','guest') or s.published is null or p->>'choice' not in ('참석','불참') or p->>'choice' is null then raise exception 'rsvp_unavailable';end if;
  if p->'publishedRevision' is distinct from s.published->'revision' then raise exception 'stale_revision';end if;
  rec:=coalesce(s.attendance->who,'{}'::jsonb);
  if rec->>'present'='true' or rec->>'paid'='true' then raise exception 'attendance_locked';end if;
  rec:=jsonb_build_object('choice',p->>'choice','role',role_name,'approved',role_name in ('officer','member'),'present',false,'paid',false,'revision',s.published->'revision');
  s.attendance:=jsonb_set(s.attendance,array[who],rec,true);
 elsif p_action='survey_vote' then
  if role_name not in ('officer','member') or not s.survey_open or s.published is not null then raise exception 'survey_unavailable';end if;
  if coalesce(p->>'date','') not in ('2026-12-16','2026-12-17') then raise exception 'invalid_survey_date';end if;
  s.survey_votes:=jsonb_set(s.survey_votes,array[who],to_jsonb(p->>'date'),true);
 elsif p_action='submit' then
  if role_name='guest' or (role_name='member' and s.published is null) then raise exception 'opinion_unavailable';end if;
  if coalesce(p->>'topic','') not in ('개최일','장소','상품권','사업·안건','기타') or char_length(btrim(coalesce(p->>'text',''))) not between 1 and 1000 then raise exception 'invalid_opinion';end if;
  if jsonb_array_length(s.opinions)>=1000 then raise exception 'opinion_limit';end if;
  s.opinions:=s.opinions||jsonb_build_array(jsonb_build_object('id',s.revision+1,'author',who,'source',role_name,'topic',p->>'topic','text',btrim(p->>'text'),'status','접수','publicStatus','접수','reply','','publicReply',''));
 else
  if role_name<>'officer' then raise exception 'officer_required';end if;
  if p->'revision' is distinct from to_jsonb(s.revision) then raise exception 'stale_revision';end if;
  if p_action='survey_set' then
   if jsonb_typeof(p->'open') is distinct from 'boolean' or p->'confirm' is distinct from 'true'::jsonb or (p->'open'='true'::jsonb and s.published is not null) then raise exception 'survey_unavailable';end if;
   s.survey_open:=(p->>'open')::boolean;
  elsif p_action='draft' then
   if coalesce(p->>'date','?') not in ('','2026-12-16','2026-12-17') or coalesce(p->>'gift','?') not in ('','청계패스','온누리상품권') or char_length(btrim(coalesce(p->>'venue',''))) not between 1 and 100 then raise exception 'invalid_plan';end if;
   if jsonb_typeof(p->'count') is distinct from 'number' or coalesce(p->>'count','') !~ '^[0-9]{1,3}$' then raise exception 'invalid_count';end if;
   n:=(p->>'count')::integer; if n not between 1 and 500 then raise exception 'invalid_count';end if;
   if jsonb_typeof(p->'budget') is distinct from 'object' or (select count(*) from jsonb_object_keys(p->'budget'))<>4 then raise exception 'invalid_budget';end if;
   foreach item in array array['banner','materials','refreshments','misc'] loop
    if jsonb_typeof(p->'budget'->item) is distinct from 'number' or coalesce(p->'budget'->>item,'') !~ '^[0-9]{1,8}$' then raise exception 'invalid_budget';end if;
    amount:=(p->'budget'->>item)::integer;if amount>10000000 then raise exception 'invalid_budget';end if;
   end loop;
   s.draft:=s.draft||jsonb_build_object('date',p->>'date','venue',btrim(p->>'venue'),'venueConfirmed',coalesce(p->'venueConfirmed'='true'::jsonb,false),'gift',p->>'gift','count',n,'budget',p->'budget');
   s.draft_editor:=who::uuid;
  elsif p_action='preparation' then
   item:=p->>'key';due_value:=coalesce(p->>'due','');
   if coalesce(item,'') not in ('bylaws','dateVenue','budget','reports','notice','finalCheck') or jsonb_typeof(p->'done') is distinct from 'boolean' or char_length(coalesce(p->>'owner',''))>80 then raise exception 'invalid_preparation';end if;
   if due_value<>'' then
    if due_value !~ '^2026-[0-9]{2}-[0-9]{2}$' then raise exception 'invalid_due';end if;
    perform due_value::date;
   end if;
   s.preparation:=jsonb_set(s.preparation,array[item],jsonb_build_object('done',p->'done','owner',btrim(coalesce(p->>'owner','')),'due',due_value),true);
  elsif p_action in ('document_save','document_approve') then
   doc_key:=p->>'kind';
   if coalesce(doc_key,'') not in ('materials','minutes') then raise exception 'invalid_document';end if;
   doc:=coalesce(s.documents->doc_key,'{}'::jsonb);
   if p_action='document_save' then
    if char_length(btrim(coalesce(p->>'text',''))) not between 1 and 6000 then raise exception 'invalid_document';end if;
    doc:=doc||jsonb_build_object('draft',btrim(p->>'text'),'editor',who,'draftRevision',s.revision+1);
   else
    if s.published is null then raise exception 'plan_not_published';end if;
    if p->'confirm' is distinct from 'true'::jsonb or doc->>'editor' is null or doc->>'editor'=who then raise exception 'separate_approval_required';end if;
    if p->'documentRevision' is distinct from doc->'draftRevision' then raise exception 'stale_document';end if;
    if doc_key='minutes' and (now() at time zone 'Asia/Seoul') < ((s.published->>'date')||' '||(s.published->>'end'))::timestamp then raise exception 'event_not_finished';end if;
    if doc->'approved'->'sourceRevision'=doc->'draftRevision' then raise exception 'unchanged_document';end if;
    doc:=doc||jsonb_build_object('approved',jsonb_build_object('text',doc->>'draft','sourceRevision',doc->'draftRevision','approvedRevision',s.revision+1,'planRevision',s.published->'revision'));
   end if;
   s.documents:=jsonb_set(s.documents,array[doc_key],doc,true);
  elsif p_action='review' then
   select (ordinality-1)::integer,value into idx,o from jsonb_array_elements(s.opinions) with ordinality where value->'id'=p->'id';
   if idx is null or coalesce(p->>'status','') not in ('검토 중','반영 예정','미반영') or char_length(coalesce(p->>'reply',''))>1000 or o->>'status'='반영 완료' then raise exception 'invalid_review';end if;
   o:=o||jsonb_build_object('status',p->>'status','reply',coalesce(p->>'reply',''));
   if p->'share'='true'::jsonb then
    if o->>'source'<>'member' then raise exception 'internal_opinion';end if;
    o:=o||jsonb_build_object('publicStatus',o->'status','publicReply',o->'reply');
   end if;
   s.opinions:=jsonb_set(s.opinions,array[idx::text],o,false);
  elsif p_action='publish' or p_action='withdraw' then
   -- Deliberate conservative gate: distinct verified tenant officer must approve saved draft.
   if s.draft_editor is null or s.draft_editor=who::uuid or p->'confirm' is distinct from 'true'::jsonb then raise exception 'separate_approval_required';end if;
   if exists(select 1 from jsonb_each(s.attendance) r where r.value->>'present'='true' or r.value->>'paid'='true') then raise exception 'attendance_locked';end if;
   if p_action='withdraw' then
    if s.published is null then raise exception 'not_published';end if;
    s.published:=null;
    s.documents:=jsonb_strip_nulls(jsonb_build_object('materials',(s.documents->'materials')-'approved'::text,'minutes',(s.documents->'minutes')-'approved'::text));
   else
    d:=s.draft;
    if d->>'date' not in ('2026-12-16','2026-12-17') or d->'venueConfirmed' is distinct from 'true'::jsonb or d->>'gift' not in ('청계패스','온누리상품권') then raise exception 'plan_not_final';end if;
    newpub:=jsonb_build_object('title',d->'title','year',d->'year','edition',d->'edition','date',d->'date','venue',d->'venue','gift',d->'gift','start',d->'start','end',d->'end','audience',d->'audience','agenda',d->'agenda');
    prev:=s.published-'revision';if prev=newpub then raise exception 'unchanged_publication';end if;
    linked:=coalesce(p->'reflectIds','[]'::jsonb);
    if jsonb_typeof(linked)<>'array' or jsonb_array_length(linked)>1000 then raise exception 'invalid_reflections';end if;
    if (select count(distinct value) from jsonb_array_elements(linked))<>jsonb_array_length(linked) then raise exception 'duplicate_reflections';end if;
    for target in select value::text from jsonb_array_elements(linked) loop
      select (ordinality-1)::integer,value into idx,o from jsonb_array_elements(s.opinions) with ordinality where (value->'id')::text=target;
      if idx is null or o->>'status'<>'반영 예정' or btrim(coalesce(o->>'reply',''))='' then raise exception 'invalid_reflection';end if;
      o:=o||jsonb_build_object('status','반영 완료','reflectedRevision',s.revision+1);
      if o->>'source'='member' then o:=o||jsonb_build_object('publicStatus','반영 완료','publicReply',o->'reply','publicReflectedRevision',s.revision+1);end if;
      s.opinions:=jsonb_set(s.opinions,array[idx::text],o,false);
    end loop;
    s.documents:=jsonb_strip_nulls(jsonb_build_object('materials',(s.documents->'materials')-'approved'::text,'minutes',(s.documents->'minutes')-'approved'::text));
    s.published:=newpub||jsonb_build_object('revision',s.revision+1);
    s.survey_open:=false;
   end if;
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
    if rec->>'present'<>'true' or rec->>'paid'='true' or p->'amount' is distinct from '10000'::jsonb or p->'gift' is distinct from s.published->'gift' then raise exception 'invalid_gift';end if;
    rec:=rec||jsonb_build_object('paid',true,'paidAmount',10000,'paidGift',s.published->'gift');
   end if;
   s.attendance:=jsonb_set(s.attendance,array[target],rec,false);
  else raise exception 'unknown_action';
  end if;
 end if;
 update public.cgma_assembly_2026 set revision=s.revision+1,draft=s.draft,draft_editor=s.draft_editor,published=s.published,opinions=s.opinions,attendance=s.attendance,preparation=s.preparation,documents=s.documents,survey_open=s.survey_open,survey_votes=s.survey_votes where id=1;
 -- No opinion text or attendee PII in audit changes.
 insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
 select auth.uid(),'site_admin','cgma_assembly_2026','1',p_action,jsonb_build_object('revision',s.revision+1) where role_name='officer';
 return public.cgma_assembly_2026_read();
end $$;
revoke all on function public.cgma_assembly_2026_write(text,jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_write(text,jsonb) to authenticated;
commit;
