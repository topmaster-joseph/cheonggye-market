-- CGMA 2026 정기총회 당일 진행(라이브): 생중계 주소·진행 상태·현재 순서·안내 한 줄.
-- 임원이 회장 승인 없이 즉시 바꾸고(당일 실시간 운영), 공개본이 있으면 누구나 읽는다.
-- 진행 순서 자체는 회장이 공개한 회의안건(published.agenda)을 그대로 쓴다. Additive: 열 하나 추가, 삭제 없음.
begin;
alter table public.cgma_assembly_2026 add column if not exists live jsonb not null default '{}'::jsonb;

create or replace function public.cgma_assembly_2026_live_set(p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; url text; st text; cur integer; note text; n integer;
begin
 if c->>'role'<>'officer' then raise exception 'officer_required';end if;
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>2000 then raise exception 'invalid_payload';end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 url:=btrim(coalesce(p->>'streamUrl',s.live->>'streamUrl',''));
 if url<>'' and (char_length(url)>500 or url !~ '^https://[^\s<>"'']+$') then raise exception 'invalid_stream_url';end if;
 st:=coalesce(p->>'status',s.live->>'status','auto');
 if st not in ('auto','before','live','ended') then raise exception 'invalid_status';end if;
 n:=coalesce(jsonb_array_length(case when jsonb_typeof(s.published->'agenda')='array' then s.published->'agenda' end),0);
 cur:=case when p ? 'current' then case when jsonb_typeof(p->'current')='number' then (p->>'current')::numeric::integer else null end else nullif(s.live->>'current','')::integer end;
 if cur is not null and (cur<0 or cur>=n) then raise exception 'invalid_current';end if;
 note:=btrim(coalesce(p->>'notice',s.live->>'notice',''));
 if char_length(note)>200 or note ~ '[<>]' then raise exception 'invalid_notice';end if;
 s.live:=jsonb_build_object('streamUrl',url,'status',st,'current',to_jsonb(cur),'notice',note,
   'updatedAt',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'));
 update public.cgma_assembly_2026 set live=s.live,revision=s.revision+1 where id=1;
 insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
 values(auth.uid(),'site_admin','cgma_assembly_2026','1','live_set',jsonb_build_object('status',st,'current',cur,'hasStream',url<>''));
 return public.cgma_assembly_2026_read();
end $$;
revoke all on function public.cgma_assembly_2026_live_set(jsonb) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_live_set(jsonb) to authenticated;

create or replace function public.cgma_assembly_2026_read()
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; roster jsonb;
begin
 select * into strict s from public.cgma_assembly_2026 where id=1;
 roster:=case when s.published is null then '[]'::jsonb else public.cgma_assembly_2026_roster(s, c->>'role'='officer') end;
 if c->>'role'='officer' then
  return jsonb_build_object('role','officer','chair',coalesce((c->>'chair')::boolean,false),'revision',s.revision,'draft',s.draft,'published',s.published,'attendance',s.attendance,'ownAttendance',s.attendance->(c->>'person'),'roster',roster,'attendingCount',jsonb_array_length(roster),'live',s.live);
 end if;
 if c->>'role'='member' then
  -- 상인회 정회원: 모든 탭과 참석자 명단(연번·상호·이름)
  return jsonb_build_object('role','member','published',s.published,'attendance',s.attendance->(c->>'person'),'roster',roster,'attendingCount',jsonb_array_length(roster),'live',s.live);
 end if;
 -- 누구나(비로그인·관계자): 총회 개요·회의안건·참가신청만. 경과보고·예산 세부와 명단은 제외.
 return jsonb_build_object('role',c->>'role','published',case when s.published is null then null else s.published-'progress'-'budgetLines'-'budgetTotal' end,
   'attendance',case when c->>'person' is null then null else s.attendance->(c->>'person') end,'attendingCount',jsonb_array_length(roster),'live',case when s.published is null then '{}'::jsonb else s.live end);
end $$;
revoke all on function public.cgma_assembly_2026_read() from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_read() to anon,authenticated;
commit;
