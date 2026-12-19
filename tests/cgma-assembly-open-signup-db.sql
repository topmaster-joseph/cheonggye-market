-- Test-only: 20261202 open signup (누구나 개요·안건·참가신청, 정회원 전체, 신청순 명단). Disposable PostgreSQL only, never production.
\ir cgma-assembly-progress-db.sql
reset role;
alter table public.people add column if not exists display_name text;
update public.people set display_name='회원'||right(id::text,1);
-- 2026-12-19: 실제 총회일(2026-12-17)이 지나 rsvp_closed 로 실패했다. 신청 마감 전 상황을 날짜와 무관하게 재현하도록 '오늘+2일'.
update public.cgma_assembly_2026 set published=jsonb_set(published,'{date}',to_jsonb(((now() at time zone 'Asia/Seoul')::date+2)::text));
\ir ../migrations/supabase/20261202_cgma_assembly_2026_open_signup.sql
\ir ../migrations/supabase/20261202_cgma_assembly_2026_open_signup.sql
grant usage on schema public to anon,authenticated;

-- 1) 비로그인: 개요·안건만(경과보고·예산 세부·명단 없음), 참석 인원 수만
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ declare r jsonb; begin r:=public.cgma_assembly_2026_read();
 if r->>'role'<>'anonymous' or r->'published' ? 'progress' or r->'published' ? 'budgetLines' or r->'published' ? 'budgetTotal' or r ? 'roster' then raise exception 'anon projection %',r;end if;
 if jsonb_array_length(r->'published'->'agenda')<1 or (r->>'attendingCount')::int<>1 then raise exception 'anon agenda/count';end if;
 r:=public.cgma_assembly_2026_public_rsvp('{"store":"청계분식","name":"홍길동"}');
 if (r->>'no')::int<>2 then raise exception 'public no %',r;end if;
 begin perform public.cgma_assembly_2026_public_rsvp('{"store":"청계 분식","name":"홍 길동"}');raise exception 'dup accepted';exception when others then if sqlerrm<>'already_registered' then raise;end if;end;
 begin perform public.cgma_assembly_2026_public_rsvp('{"store":"","name":"x"}');raise exception 'empty store';exception when others then if sqlerrm<>'store_and_name_required' then raise;end if;end;
 begin perform public.cgma_assembly_2026_public_rsvp('{"store":"<b>","name":"x"}');raise exception 'markup';exception when others then if sqlerrm<>'store_and_name_required' then raise;end if;end;
 begin perform public.cgma_assembly_2026_write('rsvp','{"choice":"참석"}');raise exception 'anon write';exception when others then if sqlerrm not like '%permission denied%' and sqlerrm<>'login_or_identity_required' then raise;end if;end;
end $$;
-- rate limit: 10 per minute
do $$ declare i int; begin for i in 1..9 loop perform public.cgma_assembly_2026_public_rsvp(jsonb_build_object('store','상점'||i,'name','이름'||i)); end loop;
 begin perform public.cgma_assembly_2026_public_rsvp('{"store":"초과","name":"초과"}');raise exception 'rate';exception when others then if sqlerrm<>'rsvp_busy' then raise;end if;end; end $$;

-- 2) 정회원: 전체 + 명단(연번·상호·이름만), 참석 신청에 상호·이름 필수, 첫 신청 시각 유지
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$ declare r jsonb; x jsonb; begin r:=public.cgma_assembly_2026_read();
 if r->>'role'<>'member' or not (r->'published' ? 'progress') or not (r->'published' ? 'budgetLines') then raise exception 'member full view';end if;
 -- 이전 화면 호환: 상호·이름 없이 신청해도 받아 주고 명단에는 회원 표시 이름
 r:=public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','publishedRevision',r->'published'->'revision'));
 if r->'roster'->11->>'name'<>'회원5' or r->'roster'->11->>'store'<>'' then raise exception 'legacy rsvp %',r->'roster'->11;end if;
 begin perform public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','store','<script>','publishedRevision',r->'published'->'revision'));raise exception 'markup member';exception when others then if sqlerrm<>'invalid_store_or_name' then raise;end if;end;
 r:=public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','store','청계약국','name','김약사','publishedRevision',r->'published'->'revision'));
 x:=r->'roster';
 if jsonb_array_length(x)<>12 or x->0->>'name'<>'회원3' or x->0->>'store'<>'' or x->1->>'store'<>'청계분식' or x->11->>'store'<>'청계약국' or (x->11->>'no')::int<>12 then raise exception 'roster order %',x;end if;
 if x->0 ? 'person' or x->0 ? 'role' then raise exception 'member roster leaks detail';end if;
 r:=public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','store','청계약국(수정)','name','김약사','publishedRevision',r->'published'->'revision'));
 if r->'roster'->11->>'store'<>'청계약국(수정)' then raise exception 'resubmit keeps order';end if;
end $$;

-- 3) 임원: 명단에 관리 정보, 비로그인 신청자 확인 가능
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb; k text; begin r:=public.cgma_assembly_2026_read();
 if r->'roster'->1->>'role'<>'public' or (r->'roster'->1->>'approved')::boolean then raise exception 'officer roster %',r->'roster'->1;end if;
 k:=r->'roster'->1->>'person';
 r:=public.cgma_assembly_2026_write('approve_guest',jsonb_build_object('person',k,'revision',r->'revision'));
 if not (r->'roster'->1->>'approved')::boolean then raise exception 'public approve';end if;
end $$;
reset role;
select 'CGMA_ASSEMBLY_OPEN_SIGNUP_DB_TEST_PASS';
