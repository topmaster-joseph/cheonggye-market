-- 정기총회 준비점검표(임원 전용) 체크 상태를 공유 저장한다(기기마다 다르지 않게).
-- 키·값 없이 부르면 현재 체크 상태만 돌려준다.
-- 기존 preparation jsonb 열을 쓰고, 키는 영문 소문자·숫자·하이픈 40자 이내만 허용한다.
create or replace function public.cgma_assembly_2026_prep(p_key text, p_done boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype;
begin
 if c->>'role' is distinct from 'officer' then raise exception 'officer_required'; end if;
 if p_key is null and p_done is null then
  return jsonb_build_object('ok',true,'checklist',coalesce((select preparation->'checklist' from public.cgma_assembly_2026 where id=1),'{}'::jsonb));
 end if;
 if p_key is null or p_key !~ '^[a-z][a-z0-9-]{1,39}$' or p_done is null then raise exception 'invalid_payload'; end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 s.preparation:=jsonb_set(coalesce(s.preparation,'{}'::jsonb),array['checklist'],coalesce(s.preparation->'checklist','{}'::jsonb)||jsonb_build_object(p_key,jsonb_build_object('done',p_done,'by',c->>'person','at',now())),true);
 update public.cgma_assembly_2026 set preparation=s.preparation where id=1;
 return jsonb_build_object('ok',true,'checklist',s.preparation->'checklist');
end $$;
revoke all on function public.cgma_assembly_2026_prep(text,boolean) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_prep(text,boolean) to authenticated;
