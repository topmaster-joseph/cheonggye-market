-- Test-only: 20261209 회의안건 담당·진행자, 출석 본인/위임, attendance_set 배열 버그 수정. Disposable PostgreSQL only, never production.
\ir cgma-assembly-open-signup-db.sql
reset role;
update public.cgma_assembly_2026 set published=jsonb_set(published,'{date}','"2026-12-01"');
\ir ../migrations/supabase/20261209_cgma_assembly_2026_attendance_add.sql
\ir ../migrations/supabase/20261209_cgma_assembly_2026_agenda_owner_presence_mode.sql
\ir ../migrations/supabase/20261209_cgma_assembly_2026_agenda_owner_presence_mode.sql
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb; k text; p jsonb; begin r:=public.cgma_assembly_2026_read();
 if r->>'role'<>'officer' then raise exception 'officer fixture %',r->>'role';end if;
 -- 1) 작업본: 안건 담당·진행자 저장, 진행자를 보내지 않으면 유지
 p:=jsonb_build_object('revision',r->'revision','date','2026-12-17','start','15:00','end','16:00','venue',coalesce(nullif(r->'draft'->>'venue',''),'센터'),
   'venueConfirmed',coalesce(r->'draft'->'venueConfirmed','false'::jsonb),'gift','쓰레기봉투 50L 1묶음','count',coalesce(r->'draft'->'count','40'::jsonb),
   'agenda',(select jsonb_agg(a||'{"owner":"총무"}') from jsonb_array_elements(r->'draft'->'agenda') a),
   'budgetLines',(select jsonb_agg(jsonb_build_object('item',b->>'item','basis',coalesce(b->>'basis',''),'qty',b->>'qty','unit',b->>'unit')) from jsonb_array_elements(r->'draft'->'budgetLines') b),
   'progress',r->'draft'->'progress','host','정경탁 기획팀장');
 r:=public.cgma_assembly_2026_write('draft',p);
 if r->'draft'->>'host'<>'정경탁 기획팀장' or r->'draft'->'agenda'->0->>'owner'<>'총무' then raise exception 'host/owner %',r->'draft';end if;
 r:=public.cgma_assembly_2026_write('draft',(p-'host')||jsonb_build_object('revision',r->'revision'));
 if r->'draft'->>'host'<>'정경탁 기획팀장' then raise exception 'host kept';end if;
 begin perform public.cgma_assembly_2026_write('draft',p||jsonb_build_object('revision',r->'revision','host','<b>'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'invalid_agenda' then raise;end if;end;
 -- 2) 출석 본인/위임 + 상태·상호 변경(이전 정의는 text[]||'status' 로 실패했음)
 k:=r->'roster'->0->>'person';
 r:=public.cgma_assembly_2026_attendance_set(jsonb_build_object('person',k,'status','present','mode','proxy','revision',r->'revision'));
 if r->'roster'->0->>'presentMode' is not null and r->'roster'->0->>'presentMode'<>'proxy' then raise exception 'roster mode';end if;
 r:=public.cgma_assembly_2026_attendance_set(jsonb_build_object('person',k,'mode','self','revision',r->'revision'));
 r:=public.cgma_assembly_2026_attendance_set(jsonb_build_object('person',k,'status','confirmed','revision',r->'revision'));
 begin perform public.cgma_assembly_2026_attendance_set(jsonb_build_object('person',k,'mode','self','revision',r->'revision'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'invalid_payload' then raise;end if;end;
 begin perform public.cgma_assembly_2026_attendance_set(jsonb_build_object('person',k,'status','present','mode','boss','revision',r->'revision'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'invalid_payload' then raise;end if;end;
 r:=public.cgma_assembly_2026_attendance_set(jsonb_build_object('person',k,'store','청계상회','revision',r->'revision'));
end $$;
reset role;
do $$ declare a jsonb; begin
 select attendance->(select key from jsonb_each(attendance) where value->>'store'='청계상회' limit 1) into a from public.cgma_assembly_2026 where id=1;
 if a is null or a ? 'presentMode' or (a->>'present')::boolean then raise exception 'attendance record %',a;end if;
 if (select count(*) from public.cgma_admin_audit where action='attendance_set')<>4 then raise exception 'audit count';end if;
 if exists(select 1 from public.cgma_admin_audit where action='attendance_set' and changes::text like '%청계상회%') then raise exception 'audit pii';end if;
end $$;
select 'CGMA_ASSEMBLY_ATTENDANCE_DB_TEST_PASS';
