-- 2026-12-09 회장 요청: 임원이 정회원(또는 당일 방문자)을 대신 참석 등록한다.
-- 키는 비로그인 신청과 같은 규칙(상호|이름 md5)에 'proxy:' 접두사 → 같은 사람 중복 등록 방지. 등록 즉시 '신청 확정'.
create or replace function public.cgma_assembly_2026_attendance_add(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; k text; store text; nm text; dup text;
begin
 if c->>'role' is distinct from 'officer' or c->>'person' is null then raise exception 'officer_required'; end if;
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>1000 then raise exception 'invalid_payload'; end if;
 store:=btrim(coalesce(p->>'store','')); nm:=btrim(coalesce(p->>'name',''));
 if char_length(nm)=0 or char_length(nm)>30 or char_length(store)>60 then raise exception 'invalid_payload'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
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
revoke all on function public.cgma_assembly_2026_attendance_add(jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_attendance_add(jsonb) to authenticated;
