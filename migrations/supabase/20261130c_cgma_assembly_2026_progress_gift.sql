-- CGMA 2026 assembly follow-up (chair 2026-11-30 19:05): 기념품을 상품권에서 쓰레기봉투 50L 1묶음으로 변경,
-- 「지난 1년간 경과보고」 순서와 목록(progress) 추가. Replaces only cgma_assembly_2026_write; no table change.
begin;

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
    if rec->>'role'<>'guest' or rec->>'approved'='true' then raise exception 'invalid_approval';end if;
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


-- 기념품 변경(상품권 → 쓰레기봉투 50L 1묶음), 지난 1년간 경과보고 순서·목록 추가. 공개본은 회장이 다시 공개해야 바뀐다.
update public.cgma_assembly_2026 set revision=revision+1, draft=draft||'{
 "gift":"쓰레기봉투 50L 1묶음",
 "agenda":[
  {"time":"15:00~15:05","kind":"진행","title":"참석자 등록·개회 및 성원보고","detail":"참석자 명단 확인, 성원 보고, 개회 선언"},
  {"time":"15:05~15:10","kind":"진행","title":"회장 인사","detail":"2026년을 돌아보며 회원께 드리는 인사"},
  {"time":"15:10~15:20","kind":"보고","title":"지난 1년간 경과보고","detail":"2025년 12월~2026년 11월 상인회 주요 활동 보고(경과보고 탭 목록)"},
  {"time":"15:20~15:30","kind":"심의·의결","title":"2026년 결산 및 감사 보고","detail":"수입·지출 결산과 감사 의견 보고 후 승인 의결"},
  {"time":"15:30~15:45","kind":"심의·의결","title":"2027년 사업계획(안) 및 예산(안)","detail":"2027년 중점 사업과 예산안 설명, 질의 후 의결"},
  {"time":"15:45~15:55","kind":"심의·의결","title":"기타 안건 및 회원 의견 수렴","detail":"임원 관련 안건(해당 시), 회원 제안 청취"},
  {"time":"15:55~16:00","kind":"진행","title":"폐회·기념촬영·기념품 전달","detail":"실제 참석자에게 쓰레기봉투 50L 1묶음 전달"}
 ],
 "budgetLines":[
  {"item":"참석 기념품","basis":"쓰레기봉투 50L(무안군 소각용 790원) 1묶음 10매 기준, 실제 참석자 1인 1묶음 · 묶음 매수 확인필요","qty":50,"unit":7900,"amount":395000},
  {"item":"다과·음료","basis":"식사 제공 없음, 1인 기준 다과·음료","qty":50,"unit":1600,"amount":80000},
  {"item":"회의 유인물 인쇄","basis":"안건·결산·사업계획 요약 인쇄","qty":50,"unit":1000,"amount":50000},
  {"item":"현수막 제작","basis":"총회 현수막 1식","qty":1,"unit":40000,"amount":40000},
  {"item":"예비비","basis":"진행 소모품 등","qty":1,"unit":30000,"amount":30000}
 ],
 "budgetTotal":595000,
 "progress":[
  {"period":"2025.12~2026.07","title":"상반기 주요 활동","detail":"확인필요 — 임원이 「경과보고 수정」에서 실제 활동을 입력"},
  {"period":"2026.08","title":"상인회 로고 시안 3종 디자인","detail":"원형 엠블럼·커뮤니티 마크·워드마크, 청록·금색(淸溪) 정체성"},
  {"period":"2026.10","title":"상인회 홈페이지 개편·대표 주소(cgma.or.kr) 결정","detail":"에코디 플랫폼 기반 공지·일정·행사 운영"},
  {"period":"2026.10","title":"상인 AI 교육 수요조사","detail":"10월 22일 마감, 결과로 AI 마케팅 교육 8회 과정 편성"},
  {"period":"2026.10.28","title":"2026 누구나 두:드림 축제 참여","detail":"국립목포대 후문 축제, 상인회 참여부스 5개 운영·방문객 5천원 쿠폰 사용 상가 모집"},
  {"period":"2026.11","title":"목포대 11월 교육 · MNU 특공대 1기 모집","detail":"무료 AI 실습교육과 1년 공동 성장 모임(11월 10일 모집 마감)"},
  {"period":"2026.11","title":"정회원 온라인 가입·승인 체계 구축","detail":"에코디 통합 로그인 기반 정회원 신청·임원 승인"},
  {"period":"2026.12.3~12.16","title":"소상공인 맞춤형 AI 활용교육 8회(예정)","detail":"청계면 도시재생센터, 선착순 15명"}
 ]}'::jsonb
where id=1;

commit;
