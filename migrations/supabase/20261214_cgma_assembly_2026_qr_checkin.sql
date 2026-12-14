-- 2026-12-14 회장 요청: 총회 출석 QR 체크.
-- 임원이 총회용 QR(코드)을 만들어 띄우거나 인쇄하면, 참석자가 휴대폰으로 찍고 상호·성명·본인/대리를 골라 스스로 출석을 체크한다.
--  · 참가신청이 있으면 그 신청에 출석을 체크하고(상호+성명 일치, 상호를 다르게 적었으면 같은 성명이 한 명일 때만),
--    로그인한 회원은 자기 신청에 바로 체크한다.
--  · 명단에 없으면 현장 참석자로 등록하면서 출석까지 체크한다(임원이 명부에서 확인·합치기).
--  · 총회 당일(공개된 날짜, 한국시간)에만 기록한다. 그 전에는 dry_run(확인만)으로 시험할 수 있다.
--  · 코드는 preparation.checkinCode 에 두며 임원만 보고 새로 만들 수 있다(read 응답에는 나가지 않는다).
--  · 분당 30건을 넘으면 잠시 거절. 감사 기록에는 개인정보(상호·이름) 없이 결과만 남긴다.

create or replace function public.cgma_assembly_2026_checkin_code(p_rotate boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; code text;
begin
 if c->>'role' is distinct from 'officer' or c->>'person' is null then raise exception 'officer_required'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 code:=s.preparation->>'checkinCode';
 if coalesce(p_rotate,false) or code is null or code !~ '^[a-z0-9]{12}$' then
  code:=substr(md5(gen_random_uuid()::text||clock_timestamp()::text),1,12);
  update public.cgma_assembly_2026 set preparation=jsonb_set(coalesce(s.preparation,'{}'::jsonb),'{checkinCode}',to_jsonb(code),true) where id=1;
  insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
  values (auth.uid(),'site_admin','cgma_assembly_2026','1','checkin_code',jsonb_build_object('rotated',true));
 end if;
 return jsonb_build_object('ok',true,'code',code,'date',s.published->>'date');
end $$;
revoke all on function public.cgma_assembly_2026_checkin_code(boolean) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_checkin_code(boolean) to authenticated;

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
  update public.cgma_assembly_2026 set revision=s.revision+1,attendance=s.attendance where id=1;
  insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
  values (auth.uid(),case when auth.uid() is null then 'public' else 'member' end,'cgma_assembly_2026','1','attendance_checkin',
   jsonb_build_object('revision',s.revision+1,'result',result,'mode',v_mode));
 end if;
 select (x->>'no')::integer into pos from jsonb_array_elements(public.cgma_assembly_2026_roster(s,true)) x where x->>'person'=target;
 return jsonb_build_object('ok',true,'status',result,'no',pos,'store',coalesce(rec->>'store',store),'name',coalesce(rec->>'name',nm),'mode',coalesce(rec->>'presentMode',v_mode));
end $$;
revoke all on function public.cgma_assembly_2026_checkin(jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_checkin(jsonb) to anon,authenticated;
