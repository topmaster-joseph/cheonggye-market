-- 2026-12-16 회장 요청: 교육이 시작되면 모집을 자동 종료하고, 필요하면 연장할 수 있게.
-- 추가만 하는 변경: cgma_programs.apply_until(모집 연장 마감일, 선택) 컬럼과 공개·저장 RPC에 그 값을 싣는다.
-- 화면 규칙(cgma-programs.js): 분류 '교육' + 상태 '모집중' + 시작일 지남 → apply_until이 오늘 이후가 아니면 '모집 종료'로 표시.
alter table public.cgma_programs add column if not exists apply_until date;
comment on column public.cgma_programs.apply_until is '모집 연장 마감일(선택). 교육 시작 후에도 이 날짜까지는 모집 중으로 표시.';

create or replace function public.cgma_programs_public()
returns jsonb language sql security definer set search_path = '' stable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', slug, 'title', title, 'category', category, 'summary', summary,
    'period_label', period_label, 'starts_on', starts_on, 'ends_on', ends_on, 'status', status,
    'apply_url', apply_url, 'apply_label', apply_label, 'image_url', image_url, 'sort_order', sort_order,
    'apply_until', apply_until)
    order by (case status when '모집중' then 0 when '준비' then 1 when '마감' then 2 else 3 end), sort_order, starts_on nulls last), '[]'::jsonb)
  from public.cgma_programs where is_public;
$$;

create or replace function public.cgma_programs_admin_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_slug text; v_action text;
begin
  if not public.cgma_is_site_admin() then return jsonb_build_object('ok', false, 'error', 'tenant_admin_required'); end if;
  v_id := nullif(p->>'id','')::uuid;
  if v_id is null then
    v_action := 'create';
    v_slug := coalesce(nullif(lower(btrim(p->>'slug')), ''), 'program-' || to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD-HH24MISS'));
    insert into public.cgma_programs (slug, title, category, summary, period_label, starts_on, ends_on, status, apply_url, apply_label, manage_url, image_url, is_public, sort_order, apply_until, updated_by)
    values (v_slug, btrim(p->>'title'), p->>'category', nullif(btrim(coalesce(p->>'summary','')),''), nullif(btrim(coalesce(p->>'period_label','')),''),
            nullif(p->>'starts_on','')::date, nullif(p->>'ends_on','')::date, coalesce(nullif(p->>'status',''),'준비'),
            nullif(btrim(coalesce(p->>'apply_url','')),''), nullif(btrim(coalesce(p->>'apply_label','')),''),
            nullif(btrim(coalesce(p->>'manage_url','')),''), nullif(btrim(coalesce(p->>'image_url','')),''),
            coalesce((p->>'is_public')::boolean, true), coalesce(nullif(p->>'sort_order','')::int, 100), nullif(p->>'apply_until','')::date, auth.uid())
    returning id into v_id;
  else
    v_action := 'update';
    update public.cgma_programs set
      title = coalesce(nullif(btrim(p->>'title'),''), title),
      category = coalesce(nullif(p->>'category',''), category),
      summary = case when p ? 'summary' then nullif(btrim(p->>'summary'),'') else summary end,
      period_label = case when p ? 'period_label' then nullif(btrim(p->>'period_label'),'') else period_label end,
      starts_on = case when p ? 'starts_on' then nullif(p->>'starts_on','')::date else starts_on end,
      ends_on = case when p ? 'ends_on' then nullif(p->>'ends_on','')::date else ends_on end,
      status = coalesce(nullif(p->>'status',''), status),
      apply_url = case when p ? 'apply_url' then nullif(btrim(p->>'apply_url'),'') else apply_url end,
      apply_label = case when p ? 'apply_label' then nullif(btrim(p->>'apply_label'),'') else apply_label end,
      manage_url = case when p ? 'manage_url' then nullif(btrim(p->>'manage_url'),'') else manage_url end,
      image_url = case when p ? 'image_url' then nullif(btrim(p->>'image_url'),'') else image_url end,
      is_public = coalesce((p->>'is_public')::boolean, is_public),
      sort_order = coalesce(nullif(p->>'sort_order','')::int, sort_order),
      apply_until = case when p ? 'apply_until' then nullif(p->>'apply_until','')::date else apply_until end,
      updated_at = now(), updated_by = auth.uid()
    where id = v_id;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  end if;
  insert into public.cgma_admin_audit (actor, actor_kind, subject, subject_id, action, changes)
  values (auth.uid(), 'site_admin', 'cgma_programs', v_id::text, v_action, p - 'id');
  return jsonb_build_object('ok', true, 'id', v_id);
exception
  when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'duplicate_slug');
end $$;
