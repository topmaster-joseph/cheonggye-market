-- Test-only: 20261204 정기총회 당일 진행(라이브). Disposable PostgreSQL only, never production.
\ir cgma-assembly-open-signup-db.sql
reset role;
\ir ../migrations/supabase/20261204_cgma_assembly_2026_live.sql
\ir ../migrations/supabase/20261204_cgma_assembly_2026_live.sql
grant usage on schema public to anon,authenticated;

-- 1) 비로그인: live 읽기 가능(빈 상태), 쓰기 불가
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ declare r jsonb; begin r:=public.cgma_assembly_2026_read();
 if r->'live' is null or r->'live'<>'{}'::jsonb then raise exception 'anon live %',r->'live';end if;
 begin perform public.cgma_assembly_2026_live_set('{"status":"live"}');raise exception 'anon live write';exception when others then if sqlerrm not like '%permission denied%' then raise;end if;end;
end $$;

-- 2) 정회원: 쓰기 불가
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$ begin perform public.cgma_assembly_2026_live_set('{"status":"live"}');raise exception 'member live write';exception when others then if sqlerrm<>'officer_required' then raise;end if;end $$;

-- 3) 임원: 주소·상태·현재 순서·안내를 바로 반영, 검증
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_live_set('{"streamUrl":"https://www.youtube.com/live/abc123","status":"live","current":0,"notice":"잠시 후 개회합니다"}');
 if r->'live'->>'streamUrl'<>'https://www.youtube.com/live/abc123' or r->'live'->>'status'<>'live' or (r->'live'->>'current')::int<>0 then raise exception 'set %',r->'live';end if;
 r:=public.cgma_assembly_2026_live_set('{"current":1}');
 if (r->'live'->>'current')::int<>1 or r->'live'->>'streamUrl'<>'https://www.youtube.com/live/abc123' or r->'live'->>'notice'<>'잠시 후 개회합니다' then raise exception 'partial keeps others %',r->'live';end if;
 r:=public.cgma_assembly_2026_live_set('{"current":null}');
 if r->'live'->'current'<>'null'::jsonb then raise exception 'auto current %',r->'live';end if;
 begin perform public.cgma_assembly_2026_live_set('{"streamUrl":"javascript:alert(1)"}');raise exception 'bad url';exception when others then if sqlerrm<>'invalid_stream_url' then raise;end if;end;
 begin perform public.cgma_assembly_2026_live_set('{"streamUrl":"http://x.kr"}');raise exception 'http url';exception when others then if sqlerrm<>'invalid_stream_url' then raise;end if;end;
 begin perform public.cgma_assembly_2026_live_set('{"status":"party"}');raise exception 'bad status';exception when others then if sqlerrm<>'invalid_status' then raise;end if;end;
 begin perform public.cgma_assembly_2026_live_set('{"current":999}');raise exception 'bad current';exception when others then if sqlerrm<>'invalid_current' then raise;end if;end;
 begin perform public.cgma_assembly_2026_live_set('{"notice":"<script>"}');raise exception 'bad notice';exception when others then if sqlerrm<>'invalid_notice' then raise;end if;end;
end $$;

-- 4) 비로그인·정회원도 갱신된 live를 읽는다
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$ declare r jsonb; begin r:=public.cgma_assembly_2026_read();
 if r->'live'->>'status'<>'live' or r->'live'->>'streamUrl' is null then raise exception 'anon sees live %',r->'live';end if;
 if r->'published' ? 'progress' then raise exception 'anon projection regressed';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$ declare r jsonb; begin r:=public.cgma_assembly_2026_read(); if r->'live'->>'status'<>'live' or not (r ? 'roster') then raise exception 'member live';end if; end $$;
reset role;
select count(*) from public.cgma_admin_audit where action='live_set';
select 'CGMA_ASSEMBLY_LIVE_DB_TEST_PASS';
