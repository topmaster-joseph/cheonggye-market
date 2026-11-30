-- Test-only fixtures for the confirmed plan (20261130b). Disposable empty PostgreSQL only, never production.
\set ON_ERROR_STOP on
do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$;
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
-- Chair (회장·최고관리자) fixture: officer #1 only.
create function private.is_platform_admin() returns boolean language sql stable as $$ select auth.uid()='10000000-0000-4000-8000-000000000001'::uuid $$;
\ir ../migrations/supabase/20261130_cgma_assembly_2026_proposal.sql
\ir ../migrations/supabase/20261130b_cgma_assembly_2026_confirmed.sql
\ir ../migrations/supabase/20261130b_cgma_assembly_2026_confirmed.sql
set role anon;
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->>'role'<>'anonymous' or r?'draft' or r->'published'<>'null'::jsonb or r?'survey' then raise exception 'anonymous disclosure';end if;
end $$;
reset role;
set role authenticated;
-- Officer #2 (not chair): sees confirmed draft, may edit, may not publish.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb; d jsonb; begin
 r:=public.cgma_assembly_2026_read();d:=r->'draft';
 if r->>'role'<>'officer' or (r->>'chair')::boolean then raise exception 'officer2 role';end if;
 if d->>'date'<>'2026-12-17' or d->>'start'<>'15:00' or d->>'end'<>'16:00' then raise exception 'confirmed date';end if;
 if (d->>'budgetTotal')::int<>700000 or (select sum((l->>'amount')::int) from jsonb_array_elements(d->'budgetLines') l)<>700000 then raise exception 'budget total';end if;
 if jsonb_array_length(d->'agenda')<>7 then raise exception 'agenda count';end if;
 begin perform public.cgma_assembly_2026_write('publish',jsonb_build_object('confirm',true,'revision',r->'revision'));raise exception 'non-chair published';exception when others then if sqlerrm<>'chair_required' then raise; end if; end;
 begin perform public.cgma_assembly_2026_write('survey_vote','{"date":"2026-12-17"}');raise exception 'survey reopened';exception when others then if sqlerrm<>'survey_closed' then raise; end if; end;
 -- Draft edit: server recomputes line amounts and total; date cannot move.
 r:=public.cgma_assembly_2026_write('draft',jsonb_build_object('revision',r->'revision','date','2026-12-17','start','15:00','end','16:00','venue','비비큐 무안청계점','venueConfirmed',false,'gift','청계패스 또는 온누리상품권','count',50,
   'agenda',d->'agenda','budgetLines',jsonb_build_array(jsonb_build_object('item','참석 상품권','basis','1인 1만원','qty','50','unit','10000','amount',1),jsonb_build_object('item','현수막','basis','1식','qty','1','unit','40000'))));
 if (r->'draft'->>'budgetTotal')::int<>540000 or (r->'draft'->'budgetLines'->0->>'amount')::int<>500000 then raise exception 'server budget math';end if;
 begin perform public.cgma_assembly_2026_write('draft',(r->'draft')||jsonb_build_object('revision',r->'revision','date','2026-12-16'));raise exception 'date moved';exception when others then if sqlerrm<>'date_confirmed' then raise; end if; end;
 -- Restore the full itemised budget for the chair test.
 perform public.cgma_assembly_2026_write('draft',jsonb_build_object('revision',r->'revision','date','2026-12-17','start','15:00','end','16:00','venue','비비큐 무안청계점','venueConfirmed',false,'gift','청계패스 또는 온누리상품권','count',50,'agenda',d->'agenda',
   'budgetLines',(select jsonb_agg(l-'amount') from jsonb_array_elements(d->'budgetLines') l)));
end $$;
-- Member before publication: nothing disclosed, no RSVP.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if r->>'role'<>'member' or r?'draft' or r->'published'<>'null'::jsonb then raise exception 'member pre-publish disclosure';end if;
 begin perform public.cgma_assembly_2026_write('rsvp','{"choice":"참석"}');raise exception 'rsvp before publish';exception when others then if sqlerrm<>'rsvp_unavailable' then raise; end if; end;
end $$;
-- Chair publishes alone (the last draft editor was officer #2; no second approval is needed either way).
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if not (r->>'chair')::boolean then raise exception 'chair flag';end if;
 r:=public.cgma_assembly_2026_write('publish',jsonb_build_object('confirm',true,'revision',r->'revision'));
 if r->'published'->>'date'<>'2026-12-17' or (r->'published'->>'budgetTotal')::int<>700000 or jsonb_array_length(r->'published'->'budgetLines')<>5 or r->'published'->>'approvedBy'<>'chair' then raise exception 'publication content';end if;
end $$;
-- Member reads published plan and registers; changes answer; second provider is the same person.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 if (r->'published'->>'budgetTotal')::int<>700000 or r?'draft' then raise exception 'member published view';end if;
 r:=public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','불참','publishedRevision',r->'published'->'revision'));
 r:=public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','publishedRevision',r->'published'->'revision'));
 if r->'attendance'->>'choice'<>'참석' or (r->'attendance'->>'approved')::boolean is not true then raise exception 'member rsvp';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000007',false);
do $$ declare r jsonb; begin r:=public.cgma_assembly_2026_read(); if r->'attendance'->>'choice'<>'참석' then raise exception 'same person via second provider';end if; end $$;
-- Guest (no CGMA workspace) registers and awaits officer confirmation.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000006',false);
do $$ declare r jsonb; begin r:=public.cgma_assembly_2026_read(); if r->>'role'<>'guest' then raise exception 'guest role';end if;
 r:=public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','publishedRevision',r->'published'->'revision'));
 if (r->'attendance'->>'approved')::boolean then raise exception 'guest auto-approved';end if; end $$;
-- Chair republishes after an edit: registrations carry over. Officer #2 approves the guest.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare r jsonb; begin
 r:=public.cgma_assembly_2026_read();
 r:=public.cgma_assembly_2026_write('draft',(r->'draft')||jsonb_build_object('revision',r->'revision','venueConfirmed',true,'budgetLines',(select jsonb_agg(l-'amount') from jsonb_array_elements(r->'draft'->'budgetLines') l)));
 r:=public.cgma_assembly_2026_write('publish',jsonb_build_object('confirm',true,'revision',r->'revision'));
 if (r->'attendance'->'00000000-0000-4000-8000-000000000003'->>'revision')::int<>(r->'published'->>'revision')::int then raise exception 'rsvp not carried over';end if;
 begin perform public.cgma_assembly_2026_write('publish',jsonb_build_object('confirm',true,'revision',r->'revision'));raise exception 'unchanged republish';exception when others then if sqlerrm<>'unchanged_publication' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb; begin r:=public.cgma_assembly_2026_read();
 r:=public.cgma_assembly_2026_write('approve_guest',jsonb_build_object('person','00000000-0000-4000-8000-000000000006','revision',r->'revision'));
 if not (r->'attendance'->'00000000-0000-4000-8000-000000000006'->>'approved')::boolean then raise exception 'guest approval';end if;
 begin perform public.cgma_assembly_2026_write('withdraw',jsonb_build_object('confirm',true,'revision',r->'revision'));raise exception 'non-chair withdraw';exception when others then if sqlerrm<>'chair_required' then raise; end if; end;
end $$;
-- Other tenant's admin is not an officer here.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
do $$ begin if public.cgma_assembly_2026_read()->>'role'<>'guest' then raise exception 'cross-tenant officer';end if; end $$;
reset role;
do $$ begin if (select count(*) from public.cgma_admin_audit where action='publish')<>2 then raise exception 'audit';end if; end $$;
select 'CGMA_ASSEMBLY_CONFIRMED_DB_TEST_PASS';
