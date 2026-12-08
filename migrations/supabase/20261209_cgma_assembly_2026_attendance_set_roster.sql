-- 2026-12-09 회장 요청: 임원이 참석자 명단의 상호·이름도 바로 고친다.
-- cgma_assembly_2026_attendance_set(p): status(선택)·store(선택)·name(선택) 중 하나 이상. 나머지 규칙은 20261207과 같음.
create or replace function public.cgma_assembly_2026_attendance_set(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); is_chair boolean:=coalesce((c->>'chair')::boolean,false);
 s public.cgma_assembly_2026%rowtype; rec jsonb; target text; st text; v_store text; v_name text; changed text[]:='{}';
begin
 if c->>'role' is distinct from 'officer' or c->>'person' is null then raise exception 'officer_required'; end if;
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>2000 then raise exception 'invalid_payload'; end if;
 st:=p->>'status'; target:=p->>'person';
 v_store:=case when p ? 'store' then btrim(coalesce(p->>'store','')) end;
 v_name:=case when p ? 'name' then btrim(coalesce(p->>'name','')) end;
 if target is null or (st is null and v_store is null and v_name is null) then raise exception 'invalid_payload'; end if;
 if st is not null and st not in ('pending','confirmed','present','gift') then raise exception 'invalid_payload'; end if;
 if (v_store is not null and char_length(v_store)>60) or (v_name is not null and (char_length(v_name)=0 or char_length(v_name)>40)) then raise exception 'invalid_payload'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if p->'revision' is distinct from to_jsonb(s.revision) then raise exception 'stale_revision'; end if;
 rec:=s.attendance->target;
 if s.published is null or rec is null or rec->>'choice'<>'참석' or rec->'revision' is distinct from s.published->'revision' then raise exception 'attendance_unavailable'; end if;
 if st is not null then
  if st in ('present','gift') and (now() at time zone 'Asia/Seoul')::date < (s.published->>'date')::date then raise exception 'event_not_started'; end if;
  rec:=(rec-'paidGift')||jsonb_build_object('approved',st<>'pending','present',st in ('present','gift'),'paid',st='gift');
  if st='gift' then rec:=rec||'{"paidGift":"쓰레기봉투 50L 1묶음"}'::jsonb; end if;
  changed:=changed||'status';
 end if;
 if v_store is not null then rec:=rec||jsonb_build_object('store',v_store); changed:=changed||'store'; end if;
 if v_name is not null then rec:=rec||jsonb_build_object('name',v_name); changed:=changed||'name'; end if;
 s.attendance:=jsonb_set(s.attendance,array[target],rec,false);
 update public.cgma_assembly_2026 set revision=s.revision+1,attendance=s.attendance where id=1;
 -- 참석자 개인정보(상호·이름 값)는 감사 기록에 남기지 않고, 바뀐 항목 이름만 남긴다.
 insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
 values (auth.uid(),'site_admin','cgma_assembly_2026','1','attendance_set',jsonb_build_object('revision',s.revision+1,'status',st,'fields',to_jsonb(changed),'chair',is_chair));
 return public.cgma_assembly_2026_read();
end $$;
revoke all on function public.cgma_assembly_2026_attendance_set(jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_attendance_set(jsonb) to authenticated;
