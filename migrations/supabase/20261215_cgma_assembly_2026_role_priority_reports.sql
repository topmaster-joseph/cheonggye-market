-- 2026-12-15 회장 요청 두 가지(총회 페이지 권한).
-- 1) 같은 사람에게 상인회 권한 줄이 여러 개(예: 최고관리자 tenant_admin + 회원 신청 승인으로 생긴 store_owner/member)일 때
--    아무 한 줄이 아니라 가장 높은 권한을 고른다. 작업공간 목록은 같은 단체를 한 줄(최근 줄)로 합치므로,
--    상인회 관리자 권한(has_tenant_admin_access)을 먼저 직접 확인한다. → 회장이 '정회원'으로 보이고 임원 탭이 사라지던 문제 해결.
-- 2) 로그인해 참가신청(참석)한 분은 정회원이 아니어도 경과보고·예산안 내용까지 본다(reportsVisible).
--    참석자 명단(roster)은 지금처럼 정회원·임원만.

create or replace function public.cgma_assembly_2026_context()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare person uuid; role_name text; w jsonb; is_chair boolean:=false;
begin
 if auth.uid() is null then return jsonb_build_object('role','anonymous'); end if;
 select li.person_id into person from public.login_identities li
 join public.people pe on pe.id=li.person_id and pe.status='active'
 where li.auth_user_id=auth.uid() and li.status='active';
 if person is null then return jsonb_build_object('role','unverified'); end if;
 -- 상인회 관리자 권한은 작업공간 목록(같은 단체를 한 줄로 합침)과 무관하게 직접 확인한다.
 if coalesce(private.has_tenant_admin_access('c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid),false) then
  role_name:='officer';
 else
  select value into w from jsonb_array_elements(public.current_site_workspaces('cgma'))
  where value->>'source'='registry' and value->>'tenant_id'='c1b26bcc-05f8-4392-b665-ec5c44008e91'
  and value->>'status'='active'
  order by case value->>'role' when 'tenant_admin' then 0 when 'store_owner' then 1 when 'member' then 2 when 'store_staff' then 3 else 9 end
  limit 1;
  role_name := case when w->>'role' in ('tenant_admin','member','store_owner','store_staff') then 'member' else 'guest' end;
 end if;
 if role_name='officer' then is_chair:=coalesce(private.is_platform_admin(),false); end if;
 return jsonb_build_object('role',role_name,'person',person,'chair',is_chair);
end $$;

create or replace function public.cgma_assembly_2026_read()
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; roster jsonb; own jsonb; reports boolean:=false;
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
 own:=case when c->>'person' is null then null else s.attendance->(c->>'person') end;
 -- 로그인해 이번 총회에 참석 신청한 분: 경과보고·예산 세부도 함께(명단은 제외)
 reports:=s.published is not null and own is not null and own->>'choice'='참석' and own->'revision' is not distinct from s.published->'revision';
 -- 누구나(비로그인·관계자): 총회 개요·회의안건·참가신청만. 경과보고·예산 세부와 명단은 제외.
 return jsonb_build_object('role',c->>'role','reportsVisible',reports,
   'published',case when s.published is null then null when reports then s.published else s.published-'progress'-'budgetLines'-'budgetTotal' end,
   'attendance',own,'attendingCount',jsonb_array_length(roster));
end $$;
