-- 2026-12-07 정기총회 참석관리: 임원이 참석자 한 명의 상태를 바로 바꾼다(되돌리기 포함).
-- 상태: pending(확인 대기) · confirmed(신청 확정) · present(출석) · gift(기념품 전달).
-- 출석·기념품 단계는 기존 규칙대로 총회 당일부터만 저장한다. 기념품은 쓰레기봉투 50L 1묶음 고정.
create or replace function public.cgma_assembly_2026_attendance_set(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); is_chair boolean:=coalesce((c->>'chair')::boolean,false);
 s public.cgma_assembly_2026%rowtype; rec jsonb; target text; st text;
begin
 if c->>'role' is distinct from 'officer' or c->>'person' is null then raise exception 'officer_required'; end if;
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>2000 then raise exception 'invalid_payload'; end if;
 st:=p->>'status'; target:=p->>'person';
 if st is null or st not in ('pending','confirmed','present','gift') or target is null then raise exception 'invalid_payload'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if p->'revision' is distinct from to_jsonb(s.revision) then raise exception 'stale_revision'; end if;
 rec:=s.attendance->target;
 if s.published is null or rec is null or rec->>'choice'<>'참석' or rec->'revision' is distinct from s.published->'revision' then raise exception 'attendance_unavailable'; end if;
 if st in ('present','gift') and (now() at time zone 'Asia/Seoul')::date < (s.published->>'date')::date then raise exception 'event_not_started'; end if;
 rec:=(rec-'paidGift')||jsonb_build_object('approved',st<>'pending','present',st in ('present','gift'),'paid',st='gift');
 if st='gift' then rec:=rec||'{"paidGift":"쓰레기봉투 50L 1묶음"}'::jsonb; end if;
 s.attendance:=jsonb_set(s.attendance,array[target],rec,false);
 update public.cgma_assembly_2026 set revision=s.revision+1,attendance=s.attendance where id=1;
 -- 참석자 개인정보는 감사 기록에 남기지 않는다.
 insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
 values (auth.uid(),'site_admin','cgma_assembly_2026','1','attendance_set',jsonb_build_object('revision',s.revision+1,'status',st,'chair',is_chair));
 return public.cgma_assembly_2026_read();
end $$;
revoke all on function public.cgma_assembly_2026_attendance_set(jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_attendance_set(jsonb) to authenticated;
