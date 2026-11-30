-- Test-only fixtures. Execute in a disposable empty PostgreSQL database, never production.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.people(id uuid primary key,status text not null);
create table public.login_identities(auth_user_id uuid primary key,person_id uuid references public.people(id),status text not null);
create table public.test_workspaces(user_id uuid primary key,role text,tenant_id uuid,status text);
create function public.current_site_workspaces(p_site text) returns jsonb language sql stable as $$
 select coalesce(jsonb_agg(jsonb_build_object('source','registry','tenant_id',tenant_id,'status',status,'role',role)),'[]'::jsonb)
 from public.test_workspaces where user_id=auth.uid() and p_site='cgma'
$$;
create function private.has_tenant_admin_access(p_tenant uuid) returns boolean language sql stable as $$
 select exists(select 1 from public.test_workspaces where user_id=auth.uid() and tenant_id=p_tenant and role='tenant_admin' and status='active')
$$;
create table public.cgma_admin_audit(actor uuid,actor_kind text,subject text,subject_id text,action text,changes jsonb);
insert into public.people select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'active' from generate_series(1,6) i;
insert into public.login_identities select ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,id,'active' from public.people cross join lateral (select right(id::text,12)::int as i) v;
-- Second verified provider for member #3 uses same canonical person.
insert into public.login_identities values('10000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000003','active');
insert into public.test_workspaces values
 ('10000000-0000-4000-8000-000000000001','tenant_admin','c1b26bcc-05f8-4392-b665-ec5c44008e91','active'),
 ('10000000-0000-4000-8000-000000000002','tenant_admin','c1b26bcc-05f8-4392-b665-ec5c44008e91','active'),
 ('10000000-0000-4000-8000-000000000003','member','c1b26bcc-05f8-4392-b665-ec5c44008e91','active'),
 ('10000000-0000-4000-8000-000000000004','tenant_admin','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active'),
 ('10000000-0000-4000-8000-000000000005','member','c1b26bcc-05f8-4392-b665-ec5c44008e91','active'),
 ('10000000-0000-4000-8000-000000000007','member','c1b26bcc-05f8-4392-b665-ec5c44008e91','active');
\ir ../migrations/supabase/20261130_cgma_assembly_2026_proposal.sql
\ir ../migrations/supabase/20261130_cgma_assembly_2026_proposal.sql
set role anon;
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->>'role'<>'anonymous' or r?'draft' or r->'published'<>'null'::jsonb then raise exception 'anonymous disclosure';end if;
 if has_function_privilege(current_user,'public.cgma_assembly_2026_write(text,jsonb)','execute') or has_table_privilege(current_user,'public.cgma_assembly_2026','select') then raise exception 'anon direct privilege';end if;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare r jsonb; p jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->>'role'<>'officer' then raise exception 'officer access';end if;
 if (r->'draft'->>'count')::integer<>50 or (r->'draft'->>'count')::integer*10000+(select sum(value::integer) from jsonb_each_text(r->'draft'->'budget'))<>700000 then raise exception 'revised default budget mismatch';end if;
 if r->'draft'->>'date'<>'' then raise exception 'date must remain undecided';end if;
 begin perform public.cgma_assembly_2026_write('draft',(r->'draft')||jsonb_build_object('date','2026-12-18','revision',r->'revision'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'invalid_plan' then raise;end if;end;
 begin perform public.cgma_assembly_2026_write('draft',(r->'draft')||jsonb_build_object('date','2026-12-15','revision',r->'revision'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'invalid_plan' then raise;end if;end;
 r:=public.cgma_assembly_2026_write('survey_set',jsonb_build_object('revision',r->'revision','open',true,'confirm',true));
 r:=public.cgma_assembly_2026_write('survey_vote','{"date":"2026-12-16"}');
 if r->'survey'->'counts'->>'2026-12-16'<>'1' then raise exception 'officer survey tally';end if;
 p:=(r->'draft')||jsonb_build_object('date','2026-12-17','venueConfirmed',true,'gift','온누리상품권','revision',r->'revision');
 r:=public.cgma_assembly_2026_write('draft',p);
 if r->'draft'->>'date'<>'2026-12-17' then raise exception 'stale write response';end if;
 begin perform public.cgma_assembly_2026_write('publish',jsonb_build_object('revision',r->'revision','confirm',true));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'separate_approval_required' then raise;end if;end;
 begin perform public.cgma_assembly_2026_write('draft',p);raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'stale_revision' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->>'role'<>'member' or r?'draft' or r->'published'<>'null'::jsonb then raise exception 'private draft leak';end if;
 if r->'survey'->'open' is distinct from 'true'::jsonb or r->'survey'?'counts' then raise exception 'survey member projection';end if;
 begin perform public.cgma_assembly_2026_write('survey_vote','{"date":"2026-12-15"}');raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'invalid_survey_date' then raise;end if;end;
 r:=public.cgma_assembly_2026_write('survey_vote','{"date":"2026-12-16"}');
 r:=public.cgma_assembly_2026_write('survey_vote','{"date":"2026-12-17"}');
 if r->'survey'->>'own'<>'2026-12-17' or r->'survey'?'counts' then raise exception 'member choice replacement';end if;
 begin perform public.cgma_assembly_2026_write('rsvp','{"choice":"참석"}');raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'rsvp_unavailable' then raise;end if;end;
 begin perform public.cgma_assembly_2026_write('publish','{}');raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'officer_required' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000007',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->'survey'->>'own'<>'2026-12-17' then raise exception 'linked identity survey response not preserved';end if;
 r:=public.cgma_assembly_2026_write('survey_vote','{"date":"2026-12-17"}');
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->'survey'->'counts'->>'2026-12-16'<>'1' or r->'survey'->'counts'->>'2026-12-17'<>'1' then raise exception 'survey one person one response';end if;
 r:=public.cgma_assembly_2026_write('publish',jsonb_build_object('revision',r->'revision','confirm',true));
 if r->'survey'->'open' is distinct from 'false'::jsonb then raise exception 'survey not closed on publication';end if;
 if r->'published'->>'date'<>'2026-12-17' or r->'published'?'budget' then raise exception 'public snapshot failure';end if;
 begin perform public.cgma_assembly_2026_write('publish',jsonb_build_object('revision',r->'revision','confirm',true));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'unchanged_publication' then raise;end if;end;
 r:=public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','publishedRevision',r->'published'->'revision'));
 if r->'ownAttendance'->>'choice'<>'참석' then raise exception 'officer self RSVP failure';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 r:=public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','publishedRevision',r->'published'->'revision'));
 if r->'attendance'->>'choice'<>'참석' then raise exception 'member RSVP failed';end if;
 r:=public.cgma_assembly_2026_write('submit','{"topic":"기타","text":"테스트 의견"}');
 if jsonb_array_length(r->'opinions')<>1 then raise exception 'own opinion projection failed';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000007',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->'attendance'->>'choice'<>'참석' or jsonb_array_length(r->'opinions')<>1 then raise exception 'linked person continuity failed';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->'attendance'<>'null'::jsonb or jsonb_array_length(r->'opinions')<>0 or r?'draft' then raise exception 'other member private data leak';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->>'role'<>'guest' or r?'draft' then raise exception 'cross tenant escalation';end if;
 begin perform public.cgma_assembly_2026_write('draft','{}');raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'officer_required' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 r:=public.cgma_assembly_2026_write('preparation',jsonb_build_object('revision',r->'revision','key','bylaws','done',true,'owner','테스트 담당','due','2026-12-03'));
 if r->'preparation'->'bylaws'->'done' is distinct from 'true'::jsonb then raise exception 'preparation update failed';end if;
 r:=public.cgma_assembly_2026_write('document_save',jsonb_build_object('revision',r->'revision','kind','materials','text','테스트 자료 초안'));
 begin perform public.cgma_assembly_2026_write('document_approve',jsonb_build_object('revision',r->'revision','kind','materials','confirm',true,'documentRevision',r->'documents'->'materials'->'draftRevision'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'separate_approval_required' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r?'preparation' or r?'documents' or r->'materials' is distinct from 'null'::jsonb then raise exception 'draft preparation or document leak';end if;
 begin perform public.cgma_assembly_2026_write('document_save','{}');raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'officer_required' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 r:=public.cgma_assembly_2026_write('document_approve',jsonb_build_object('revision',r->'revision','kind','materials','confirm',true,'documentRevision',r->'documents'->'materials'->'draftRevision'));
 if r->'documents'->'materials'->'approved'->>'text' is distinct from '테스트 자료 초안' then raise exception 'approved summary missing';end if;
 r:=public.cgma_assembly_2026_write('document_save',jsonb_build_object('revision',r->'revision','kind','minutes','text','테스트 회의록 초안'));
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if (now() at time zone 'Asia/Seoul') < timestamp '2026-12-17 16:00:00' then
 begin perform public.cgma_assembly_2026_write('document_approve',jsonb_build_object('revision',r->'revision','kind','minutes','confirm',true,'documentRevision',r->'documents'->'minutes'->'draftRevision'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'event_not_finished' then raise;end if;end;
 end if;
 r:=public.cgma_assembly_2026_write('document_save',jsonb_build_object('revision',r->'revision','kind','materials','text','새로운 비공개 초안'));
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->'materials'->>'text' is distinct from '테스트 자료 초안' or r?'documents' or r->'minutes' is distinct from 'null'::jsonb then raise exception 'approved version or minutes isolation failure';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->'materials' is distinct from 'null'::jsonb or r?'documents' then raise exception 'guest document leak';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 r:=public.cgma_assembly_2026_write('draft',(r->'draft')||jsonb_build_object('revision',r->'revision','date','2026-12-16'));
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 r:=public.cgma_assembly_2026_write('publish',jsonb_build_object('revision',r->'revision','confirm',true));
 if r->'documents'->'materials'?'approved' or r->'published'->>'date' is distinct from '2026-12-16' then raise exception 'old material approval survived plan change';end if;
end $$;
reset role;
\echo CGMA_ASSEMBLY_DISPOSABLE_DB_TEST_PASS
