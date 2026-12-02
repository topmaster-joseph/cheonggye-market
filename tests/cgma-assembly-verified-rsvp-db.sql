-- Synthetic, disposable database only; test prior lifecycle first.
\set ON_ERROR_STOP on
\ir cgma-assembly-progress-db.sql
do $$begin if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;end $$;
create table public.stores(id uuid primary key,tenant_id uuid not null,name text not null,is_published boolean not null);
insert into public.stores values
 ('30000000-0000-4000-8000-000000000001','c1b26bcc-05f8-4392-b665-ec5c44008e91','fixture shop 1',true),
 ('30000000-0000-4000-8000-000000000002','c1b26bcc-05f8-4392-b665-ec5c44008e91','fixture shop 2',true),
 ('30000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','wrong tenant',true);
-- Restore the fixture date only; preserve the existing checked-in/paid record.
update public.cgma_assembly_2026 set published=jsonb_set(published,'{date}','"2026-12-17"');
create temporary table before_migration as select revision,attendance,published,draft from public.cgma_assembly_2026 where id=1;
\ir ../migrations/supabase/20261201_cgma_assembly_verified_rsvp.sql
\ir ../migrations/supabase/20261201_cgma_assembly_verified_rsvp.sql
do $$begin
 if exists(select 1 from public.cgma_assembly_2026 s,before_migration b where s.attendance is distinct from b.attendance or s.revision<>b.revision or s.published is distinct from b.published or s.draft is distinct from b.draft) then raise exception 'migration mutated assembly';end if;
 if has_function_privilege('authenticated','public.cgma_assembly_2026_verified_rsvp(uuid,uuid,text,uuid,text,text,bigint,timestamptz)','execute') or has_function_privilege('anon','public.cgma_assembly_2026_verified_rsvp(uuid,uuid,text,uuid,text,text,bigint,timestamptz)','execute') then raise exception 'public privilege leak';end if;
end $$;
select (published->>'revision')::bigint as pubrev from public.cgma_assembly_2026 where id=1 \gset
select set_config('fixture.pubrev',:'pubrev',false);
set role service_role;
do $$begin
 begin perform public.cgma_assembly_2026_verified_rsvp('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005','참석','30000000-0000-4000-8000-000000000001','fixture name','01000001234',current_setting('fixture.pubrev')::bigint,clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'verified_rsvp_unavailable' then raise;end if;end;
end $$;
reset role;
-- Synthetic enable, never executed against hosted data.
update private.cgma_assembly_2026_roster_release set enabled=true where id=1;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$declare r jsonb;begin
 r:=public.cgma_assembly_2026_read();
 if r->>'rosterParticipationVersion'<>'1' then raise exception 'gate not exposed';end if;
 begin perform public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','publishedRevision',r->'published'->'revision'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'verified_rsvp_required' then raise;end if;end;
end $$;
reset role;
set role service_role;
do $$declare rev bigint:=current_setting('fixture.pubrev')::bigint; u uuid:='10000000-0000-4000-8000-000000000005'; who uuid:='00000000-0000-4000-8000-000000000005'; shop uuid:='30000000-0000-4000-8000-000000000001';begin
 begin perform public.cgma_assembly_2026_verified_rsvp(u,'00000000-0000-4000-8000-000000000006','참석',shop,'fixture name','01000001234',rev,clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'identity_required' then raise;end if;end;
 begin perform public.cgma_assembly_2026_verified_rsvp(u,who,'참석',shop,'fixture name','01000001234',rev-1,clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'stale_revision' then raise;end if;end;
 begin perform public.cgma_assembly_2026_verified_rsvp(u,who,'참석',shop,'fixture name','01000001234',rev,clock_timestamp()-interval '30 seconds');raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'roster_verification_stale' then raise;end if;end;
 begin perform public.cgma_assembly_2026_verified_rsvp(u,who,'참석','30000000-0000-4000-8000-000000000003','fixture name','01000001234',rev,clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'store_not_eligible' then raise;end if;end;
 perform public.cgma_assembly_2026_verified_rsvp(u,who,'참석',shop,'fixture name','01000001234',rev,clock_timestamp());
 begin perform public.cgma_assembly_2026_verified_rsvp('10000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000006','참석',shop,'fixture other','01000005678',rev,clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'store_already_registered' then raise;end if;end;
 begin perform public.cgma_assembly_2026_verified_rsvp('10000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000003','불참',null,null,null,rev,null);raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'attendance_locked' then raise;end if;end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$declare r jsonb;begin r:=public.cgma_assembly_2026_read();if r->'attendance'->>'phone'<>'01000001234' or r->'attendance'->>'store'<>'fixture shop 1' or r->'attendance'->>'rosterVerified'<>'true' then raise exception 'self prefill failed';end if;end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$declare r jsonb;begin r:=public.cgma_assembly_2026_read();if r->'attendance'->'00000000-0000-4000-8000-000000000005'->>'phone'<>'010****1234' then raise exception 'officer phone unmasked';end if;end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000006',false);
do $$declare r jsonb;begin r:=public.cgma_assembly_2026_read();if r->'attendance' is distinct from 'null'::jsonb or r?'ownAttendance' then raise exception 'other member disclosure';end if;end $$;
reset role;
set role service_role;
do $$declare rev bigint:=current_setting('fixture.pubrev')::bigint;begin
 perform public.cgma_assembly_2026_verified_rsvp('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005','불참',null,null,null,rev,null);
 perform public.cgma_assembly_2026_verified_rsvp('10000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000006','참석','30000000-0000-4000-8000-000000000001','fixture other','01000005678',rev,clock_timestamp());
end $$;
reset role;
do $$declare s jsonb;begin select attendance into s from public.cgma_assembly_2026 where id=1;
 if s->'00000000-0000-4000-8000-000000000005'?'phone' or s->'00000000-0000-4000-8000-000000000005'?'storeId' then raise exception 'decline retained unnecessary contact';end if;
 if s->'00000000-0000-4000-8000-000000000003'->>'paid'<>'true' then raise exception 'existing gift lost';end if;
end $$;
-- Emergency pause must not reopen old writes, even if the flag is accidentally cleared.
update private.cgma_assembly_2026_roster_release set enabled=false,cutover_started=false where id=1;
do $$begin if not (select cutover_started from private.cgma_assembly_2026_roster_release where id=1) then raise exception 'cutover reset';end if;end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$declare r jsonb;begin
 r:=public.cgma_assembly_2026_read();
 if r->>'rosterParticipationPaused'<>'true' or r?'rosterParticipationVersion' then raise exception 'pause projection';end if;
 begin perform public.cgma_assembly_2026_write('rsvp',jsonb_build_object('choice','참석','publishedRevision',r->'published'->'revision'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'verified_rsvp_required' then raise;end if;end;
end $$;
reset role;
select 'CGMA_VERIFIED_RSVP_DB_TEST_PASS';

-- Account-specific reviewer authority against synthetic existing office records.
create table public.organization_terms(id uuid primary key,tenant_id uuid,status text,starts_on date,ends_on date);
create table public.organization_officers(id uuid primary key,tenant_id uuid,term_id uuid,office_key text);
create table public.organization_office_rules(tenant_id uuid,office_key text,active boolean);
insert into public.organization_terms values('40000000-0000-4000-8000-000000000001','c1b26bcc-05f8-4392-b665-ec5c44008e91','current','2020-01-01','2099-12-31');
insert into public.organization_officers values('50000000-0000-4000-8000-000000000001','c1b26bcc-05f8-4392-b665-ec5c44008e91','40000000-0000-4000-8000-000000000001','secretary');
insert into public.organization_office_rules values('c1b26bcc-05f8-4392-b665-ec5c44008e91','secretary',true);
\ir ../migrations/supabase/20261201_cgma_roster_reviewer_authority.sql
\ir ../migrations/supabase/20261201_cgma_roster_reviewer_authority.sql
do $$begin
 if exists(select 1 from private.cgma_roster_reviewer_bindings) or has_table_privilege('authenticated','private.cgma_roster_reviewer_bindings','insert') or has_function_privilege('anon','public.cgma_roster_review_authority()','execute') then raise exception 'unexpected seeded or public grant';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$begin if public.cgma_roster_review_authority() or public.cgma_roster_review_target('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005') then raise exception 'implicit platform authority';end if;end $$;
reset role;
-- Explicit synthetic approval, never production authority provisioning.
insert into private.cgma_roster_reviewer_bindings(auth_user_id,person_id,officer_id,approved_by) values('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$begin
 if not public.cgma_roster_review_authority() then raise exception 'bound reviewer denied';end if;
 if not public.cgma_roster_review_target('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005') or public.cgma_roster_review_target('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000006') then raise exception 'target binding';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000007',false);
do $$begin if public.cgma_roster_review_authority() then raise exception 'other linked login inherited reviewer';end if;end $$;
reset role;
update public.organization_terms set status='closed';
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$begin if public.cgma_roster_review_authority() then raise exception 'expired office retained review authority';end if;end $$;
reset role;
select 'CGMA_ROSTER_REVIEW_AUTHORITY_TEST_PASS';

-- Separate materials publication: exact Korea-time boundary, current chair and private delivery.
\ir ../migrations/supabase/20261201z_cgma_assembly_materials_release.sql
\ir ../migrations/supabase/20261201z_cgma_assembly_materials_release.sql
do $$begin
 if private.cgma_assembly_materials_ready('2026-12-17 14:59:59+09') or not private.cgma_assembly_materials_ready('2026-12-17 15:00:00+09') then raise exception 'materials time gate';end if;
 if has_function_privilege('authenticated','public.cgma_assembly_materials_member(uuid,uuid,timestamptz)','execute') or has_table_privilege('authenticated','private.cgma_assembly_materials_release','select') then raise exception 'material access leak';end if;
end $$;
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$declare r jsonb;begin
 r:=public.cgma_assembly_2026_read();
 if r->'published' ?| array['agenda','progress','budgetLines','budgetTotal','annualFinance','count','theme','audience'] then raise exception 'anonymous materials leaked';end if;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$declare r jsonb;begin
 r:=public.cgma_assembly_2026_read();
 if r->'published' ?| array['agenda','progress','budgetLines','budgetTotal','annualFinance','count','theme','audience'] then raise exception 'member materials leaked';end if;
 begin perform public.cgma_assembly_materials_publish((r->'published'->>'revision')::bigint,true);raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'chair_required' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$declare r jsonb;begin
 r:=public.cgma_assembly_2026_read();
 if r?'draft' or r->>'role'='officer' or r->'published' ?| array['agenda','progress','budgetLines','budgetTotal'] then raise exception 'unbound admin document bypass';end if;
 begin perform public.cgma_assembly_2026_write('draft','{}'::jsonb);raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'officer_required' then raise;end if;end;
 begin perform public.cgma_assembly_materials_publish((r->'published'->>'revision')::bigint,true);raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'chair_required' then raise;end if;end;
end $$;
reset role;
set role service_role;
do $$declare r jsonb;begin
 r:=public.cgma_assembly_materials_member('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005',clock_timestamp());
 if r->>'status'<>'agenda_only' or r?'materials' or jsonb_typeof(r->'agenda') is distinct from 'array' then raise exception 'unapproved materials exposed or agenda unavailable';end if;
end $$;
reset role;
select 'CGMA_MATERIALS_PRIVACY_TEST_PASS';

-- Register a synthetic chair in the test only, never seed a hosted grant.
update public.organization_terms set status='current';
insert into public.organization_officers values('50000000-0000-4000-8000-000000000002','c1b26bcc-05f8-4392-b665-ec5c44008e91','40000000-0000-4000-8000-000000000001','chair');
insert into public.organization_office_rules values('c1b26bcc-05f8-4392-b665-ec5c44008e91','chair',true);
insert into private.cgma_roster_reviewer_bindings(auth_user_id,person_id,officer_id,approved_by) values('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003');
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$declare r jsonb;begin r:=public.cgma_assembly_2026_read();if r->>'chair'<>'true' or not (r->'draft'?'progress') then raise exception 'bound chair document access missing';end if;end $$;
reset role;

-- Simulate time after the assembly only in the disposable DB, never hosted.
create or replace function private.cgma_assembly_materials_ready(p_at timestamptz)
returns boolean language sql immutable set search_path='' as $$ select true $$;
insert into private.cgma_assembly_materials_release(id,published_revision,approved_by,approved_at,snapshot)
select 1,(published->>'revision')::bigint,'10000000-0000-4000-8000-000000000001',clock_timestamp(),jsonb_build_object('progress',published->'progress','budgetLines',published->'budgetLines','budgetTotal',published->'budgetTotal') from public.cgma_assembly_2026 where id=1;
set role anon;
select set_config('request.jwt.claim.sub','',false);
do $$declare r jsonb;begin r:=public.cgma_assembly_2026_read();if r->'published' ?| array['agenda','progress','budgetLines','budgetTotal'] or r->>'materialsAvailable'<>'true' then raise exception 'post-event public privacy failed';end if;end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$declare r jsonb;begin r:=public.cgma_assembly_2026_read();if r->'published' ?| array['agenda','progress','budgetLines','budgetTotal'] then raise exception 'post-event direct member RPC leak';end if;end $$;
reset role;
set role service_role;
do $$declare r jsonb;begin r:=public.cgma_assembly_materials_member('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005',clock_timestamp());if r->>'status'<>'released' or not (r?'agenda' and r?'materials') then raise exception 'member release missing';end if;end $$;
reset role;
select 'CGMA_POST_EVENT_MEMBER_PRIVACY_TEST_PASS';

-- Separate pending requests must not mutate actual attendance or member privileges.
\ir ../migrations/supabase/20261201zz_cgma_special_participation_requests.sql
\ir ../migrations/supabase/20261201zz_cgma_special_participation_requests.sql
do $$begin
 if not private.cgma_assembly_special_open('2026-12-17 15:59:59+09') or private.cgma_assembly_special_open('2026-12-17 16:00:00+09') then raise exception 'special request deadline';end if;
 if has_table_privilege('authenticated','private.cgma_assembly_2026_special_requests','select') or has_function_privilege('anon','public.cgma_assembly_2026_special_request(text,jsonb)','execute') then raise exception 'special privacy boundary';end if;
end $$;
create or replace function private.cgma_assembly_special_open(p_at timestamptz) returns boolean language sql immutable set search_path='' as $$ select true $$;
update private.cgma_assembly_2026_roster_release set enabled=true where id=1;
create temp table before_special_requests as select attendance,revision from public.cgma_assembly_2026 where id=1;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$declare p jsonb; r jsonb; begin
 r:=public.cgma_assembly_2026_special_request('stores');if jsonb_array_length(r)<>2 then raise exception 'store scope';end if;
 p:=jsonb_build_object('kind','proxy','storeId','30000000-0000-4000-8000-000000000001','name','fixture delegate','phone','01000001234','consent',true,'publishedRevision',current_setting('fixture.pubrev')::bigint);
 r:=public.cgma_assembly_2026_special_request('submit',p);
 if r->>'status'<>'pending' then raise exception 'pending request missing';end if;
 r:=public.cgma_assembly_2026_special_request('read');
 if r->>'phone'<>'01000001234' or r->>'kind'<>'proxy' then raise exception 'own request missing';end if;
 begin perform public.cgma_assembly_2026_special_request('submit',p);raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'stale_request' then raise;end if;end;
 begin perform public.cgma_assembly_2026_special_queue();raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'officer_required' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$declare r jsonb;begin r:=public.cgma_assembly_2026_special_queue();if jsonb_array_length(r)<>1 or r->0->>'phoneMasked'<>'010****1234' or r->0?'phone' then raise exception 'review queue privacy';end if;end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$declare r jsonb;begin
 r:=public.cgma_assembly_2026_special_request('read');
 perform public.cgma_assembly_2026_special_request('withdraw',jsonb_build_object('version',r->'version','publishedRevision',current_setting('fixture.pubrev')::bigint));
 if public.cgma_assembly_2026_special_request('read')->>'status'<>'withdrawn' then raise exception 'withdrawal missing';end if;
end $$;
reset role;
do $$begin if exists(select 1 from before_special_requests b,public.cgma_assembly_2026 s where b.attendance is distinct from s.attendance or b.revision<>s.revision) then raise exception 'pending request mutated attendance';end if;end $$;
select 'CGMA_SPECIAL_REQUEST_PENDING_TEST_PASS';

-- Same-day applicant can only become confirmed after the trusted member broker
-- rechecks the approved roster. Pending proxy cannot turn into self RSVP.
update private.cgma_assembly_2026_special_requests set updated_at=clock_timestamp()-interval '1 minute' where person_id='00000000-0000-4000-8000-000000000005';
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$declare r jsonb;begin
 r:=public.cgma_assembly_2026_special_request('read');
 perform public.cgma_assembly_2026_special_request('submit',jsonb_build_object('kind','proxy','storeId','30000000-0000-4000-8000-000000000002','name','fixture','phone','01000001234','consent',true,'version',r->'version','publishedRevision',current_setting('fixture.pubrev')::bigint));
end $$;
reset role;
set role service_role;
do $$begin
 begin perform public.cgma_assembly_2026_verified_rsvp('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005','참석','30000000-0000-4000-8000-000000000002','fixture','01000001234',current_setting('fixture.pubrev')::bigint,clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'pending_proxy_request' then raise;end if;end;
end $$;
reset role;
update private.cgma_assembly_2026_special_requests set updated_at=clock_timestamp()-interval '1 minute' where person_id='00000000-0000-4000-8000-000000000005';
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$declare r jsonb;begin
 r:=public.cgma_assembly_2026_special_request('read');
 perform public.cgma_assembly_2026_special_request('submit',jsonb_build_object('kind','same_day_member','storeId','30000000-0000-4000-8000-000000000002','name','fixture','phone','01000001234','consent',true,'version',r->'version','publishedRevision',current_setting('fixture.pubrev')::bigint));
end $$;
reset role;
set role service_role;
do $$declare u uuid:='10000000-0000-4000-8000-000000000005'; p uuid:='00000000-0000-4000-8000-000000000005'; rev bigint:=current_setting('fixture.pubrev')::bigint; shop uuid:='30000000-0000-4000-8000-000000000002';begin
 begin perform public.cgma_assembly_2026_verified_rsvp(u,p,'참석','30000000-0000-4000-8000-000000000001','fixture','01000001234',rev,clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'special_request_store_mismatch' then raise;end if;end;
 begin perform public.cgma_assembly_2026_verified_rsvp(u,p,'참석',shop,'fixture','01000001234',rev,clock_timestamp()-interval '30 seconds');raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'membership_fees_unconfirmed' then raise;end if;end;
end $$;
reset role;
do $$begin if (select status from private.cgma_assembly_2026_special_requests where person_id='00000000-0000-4000-8000-000000000005')<>'pending' then raise exception 'invalid verification changed pending';end if;end $$;

-- Both fees require explicit administrator confirmation; client flags are not proof.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$declare r jsonb;begin
 r:=public.cgma_assembly_2026_special_request('read');
 if r->>'joiningFeeConfirmed'<>'false' or r->>'annualFeeConfirmed'<>'false' then raise exception 'unexpected paid status';end if;
 begin perform public.cgma_assembly_2026_confirm_new_member_fees('00000000-0000-4000-8000-000000000005',(r->>'version')::bigint,true,true);raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'officer_required' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$declare q jsonb;begin
 q:=public.cgma_assembly_2026_special_queue()->0;
 if q->>'note'<>'신규신청자' or q->>'joiningFeeConfirmed'<>'false' then raise exception 'new applicant not marked';end if;
 if public.cgma_roster_review_target('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005') or public.cgma_new_member_access_review_ready('10000000-0000-4000-8000-000000000005') then raise exception 'unpaid roster/access review bypass';end if;
 perform public.cgma_assembly_2026_confirm_new_member_fees((q->>'personId')::uuid,(q->>'version')::bigint,true,false);
 if public.cgma_roster_review_target('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005') or public.cgma_new_member_access_review_ready('10000000-0000-4000-8000-000000000005') then raise exception 'partial payment bypass';end if;
end $$;
reset role;
set role service_role;
do $$begin
 begin perform public.cgma_assembly_2026_verified_rsvp('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005','참석','30000000-0000-4000-8000-000000000002','fixture','01000001234',current_setting('fixture.pubrev')::bigint,clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'membership_fees_unconfirmed' then raise;end if;end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$declare q jsonb;begin
 q:=public.cgma_assembly_2026_special_queue()->0;
 if q->>'joiningFeeConfirmed'<>'true' or q->>'annualFeeConfirmed'<>'false' then raise exception 'partial receipt state';end if;
 perform public.cgma_assembly_2026_confirm_new_member_fees((q->>'personId')::uuid,(q->>'version')::bigint,false,true);
 if not public.cgma_roster_review_target('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005') or not public.cgma_new_member_access_review_ready('10000000-0000-4000-8000-000000000005') then raise exception 'verified fees denied';end if;
 if public.cgma_assembly_2026_special_queue()->0->>'status'<>'pending' then raise exception 'fees alone completed application';end if;
end $$;
reset role;
set role service_role;
select public.cgma_assembly_2026_verified_rsvp('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005','참석','30000000-0000-4000-8000-000000000002','fixture','01000001234',current_setting('fixture.pubrev')::bigint,clock_timestamp());
reset role;
do $$declare rec jsonb;begin
 if (select status from private.cgma_assembly_2026_special_requests where person_id='00000000-0000-4000-8000-000000000005')<>'completed' then raise exception 'same-day request not completed';end if;
 select attendance->'00000000-0000-4000-8000-000000000005' into rec from public.cgma_assembly_2026 where id=1;
 if rec->>'choice'<>'참석' or rec->>'rosterVerified'<>'true' or rec->>'present'<>'false' or rec->>'paid'<>'false' or rec->>'note'<>'신규신청자' then raise exception 'incorrect completed RSVP';end if;
end $$;
select 'CGMA_SAME_DAY_ATOMIC_CONVERSION_TEST_PASS';

select 'CGMA_NEW_MEMBER_FEE_GATE_TEST_PASS';

update private.cgma_assembly_2026_roster_release set enabled=false where id=1;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$begin if public.cgma_new_member_access_review_ready('10000000-0000-4000-8000-000000000005') then raise exception 'self approval via access review';end if;end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$begin if public.cgma_new_member_access_review_ready('10000000-0000-4000-8000-000000000006') then raise exception 'missing receipt via paused release';end if;end $$;
reset role;
select 'CGMA_LEGACY_ACCESS_FEE_GATE_TEST_PASS';

-- General membership intake must work outside the assembly deadline.
-- Fresh canonical person, unlike fixture 6 which already has confirmed attendance.
insert into public.people(id,status) values('00000000-0000-4000-8000-000000000008','active');
insert into public.login_identities(auth_user_id,person_id,status) values('10000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000008','active');
-- These users/stores and all receipt records are synthetic disposable fixtures.
update private.cgma_assembly_2026_roster_release set enabled=true where id=1;
create or replace function private.cgma_assembly_special_open(p_at timestamptz) returns boolean language sql immutable set search_path='' as $$ select false $$;
create temporary table before_general_join as select attendance,revision from public.cgma_assembly_2026 where id=1;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000008',false);
do $$declare r jsonb; payload jsonb:=jsonb_build_object('name','fixture new owner','phone','01000005678','storeName','fixture proposed new shop','consent',true,'joiningFeeConfirmed',true,'annualFeeConfirmed',true);begin
 r:=public.cgma_new_member_application('submit',payload);
 if r->>'status'<>'pending' then raise exception 'general intake failed after assembly';end if;
 r:=public.cgma_new_member_application('read');
 if r->>'assemblyRequested'<>'false' or r->>'joiningFeeConfirmed'<>'false' or r->>'annualFeeConfirmed'<>'false' or r->>'storeId' is not null then raise exception 'general intake granted authority or published shop';end if;
 if public.cgma_new_member_application('submit',payload)->>'alreadyPending'<>'true' then raise exception 'duplicate general request';end if;
 begin perform public.cgma_new_member_application('submit',payload||jsonb_build_object('storeName','different shop'));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'existing_request_review_required' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$declare q jsonb;begin
 select value into q from jsonb_array_elements(public.cgma_assembly_2026_special_queue()) where value->>'personId'='00000000-0000-4000-8000-000000000008';
 if q->>'note'<>'신규신청자' or q->>'assemblyRequested'<>'false' or q->>'store'<>'fixture proposed new shop' then raise exception 'general queue missing';end if;
 begin perform public.cgma_assembly_2026_confirm_new_member_fees((q->>'personId')::uuid,(q->>'version')::bigint,true,true);raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'store_confirmation_required' then raise;end if;end;
 begin perform public.cgma_new_member_resolve_store((q->>'personId')::uuid,(q->>'version')::bigint,'30000000-0000-4000-8000-000000000003');raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'store_not_eligible' then raise;end if;end;
 perform public.cgma_new_member_resolve_store((q->>'personId')::uuid,(q->>'version')::bigint,'30000000-0000-4000-8000-000000000001');
 select value into q from jsonb_array_elements(public.cgma_assembly_2026_special_queue()) where value->>'personId'='00000000-0000-4000-8000-000000000008';
 perform public.cgma_assembly_2026_confirm_new_member_fees((q->>'personId')::uuid,(q->>'version')::bigint,true,true);
 if not public.cgma_new_member_access_review_ready('10000000-0000-4000-8000-000000000008') then raise exception 'general application verified receipt gate';end if;
end $$;
reset role;
do $$begin
 if exists(select 1 from before_general_join b,public.cgma_assembly_2026 s where b.attendance is distinct from s.attendance or b.revision<>s.revision) then raise exception 'general member request mutated assembly';end if;
 if (select count(*) from public.stores)<>3 then raise exception 'application automatically created a store';end if;
 if not exists(select 1 from private.cgma_assembly_2026_special_requests where person_id='00000000-0000-4000-8000-000000000008' and status='pending' and not assembly_requested) then raise exception 'receipts granted membership or attendance';end if;
end $$;
select 'CGMA_SHARED_GENERAL_JOIN_TEST_PASS';

-- Joining fees and general membership remain intact when event intent changes.
create or replace function private.cgma_assembly_special_open(p_at timestamptz) returns boolean language sql immutable set search_path='' as $$ select true $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000008',false);
do $$declare r jsonb; v bigint;begin
 r:=public.cgma_assembly_2026_special_request('read');v:=(r->>'version')::bigint;
 r:=public.cgma_assembly_2026_special_request('attendance_intent',jsonb_build_object('attend',true,'version',v,'publishedRevision',current_setting('fixture.pubrev')::bigint));
 if r->>'assemblyRequested'<>'true' or r->>'status'<>'pending' then raise exception 'intent not recorded';end if;
 r:=public.cgma_assembly_2026_special_request('read');
 if r->>'joiningFeeConfirmed'<>'true' or r->>'annualFeeConfirmed'<>'true' then raise exception 'receipt lost';end if;
 begin perform public.cgma_assembly_2026_special_request('attendance_intent',jsonb_build_object('attend',false,'version',v,'publishedRevision',current_setting('fixture.pubrev')::bigint));raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'stale_request' then raise;end if;end;
 perform public.cgma_assembly_2026_special_request('attendance_intent',jsonb_build_object('attend',false,'version',r->'version','publishedRevision',current_setting('fixture.pubrev')::bigint));
 r:=public.cgma_new_member_application('read');
 if r->>'assemblyRequested'<>'false' or r->>'status'<>'pending' or r->>'joiningFeeConfirmed'<>'true' or r->>'annualFeeConfirmed'<>'true' then raise exception 'cancel mutated membership';end if;
end $$;
reset role;
do $$begin if exists(select 1 from before_general_join b,public.cgma_assembly_2026 s where b.attendance is distinct from s.attendance or b.revision<>s.revision) then raise exception 'intent mutated attendance';end if;end $$;
select 'CGMA_MEMBERSHIP_ATTENDANCE_INTENT_TEST_PASS';

-- Minimal disposable schema for the existing account-review integration.
create table public.site_access_requests(id uuid primary key,user_id uuid not null,email text not null,site_key text not null,tenant_id uuid,requested_role text not null,status text not null,reviewed_by uuid,reviewed_at timestamptz);
create table public.site_access_registry(email text,site_key text,tenant_id uuid,role text,status text);
create table public.tenant_members(user_id uuid,tenant_id uuid,role text,status text);
grant select,insert,update,delete on public.site_access_requests to authenticated,service_role;
\ir ../migrations/supabase/20261202_cgma_new_member_account_approval.sql
\ir ../migrations/supabase/20261202_cgma_new_member_account_approval.sql
insert into public.site_access_registry values('fixture8@example.invalid','cgma','c1b26bcc-05f8-4392-b665-ec5c44008e91','member','active');
insert into public.tenant_members values('10000000-0000-4000-8000-000000000008','c1b26bcc-05f8-4392-b665-ec5c44008e91','member','active');
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000008',false);
do $$begin
 if public.cgma_new_member_application('read')->>'accountApproved'<>'false' then raise exception 'fees and registry alone approved';end if;
 begin insert into public.site_access_requests values('80000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000008','fixture8@example.invalid','cgma','c1b26bcc-05f8-4392-b665-ec5c44008e91','member','approved','10000000-0000-4000-8000-000000000001',clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'cgma_review_api_required' then raise;end if;end;
 -- Non-CGMA records continue to use the existing policy.
 insert into public.site_access_requests values('80000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000008','fixture8@example.invalid','other','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','member','pending',null,null);
 update public.site_access_requests set status='rejected' where id='80000000-0000-4000-8000-000000000009';
end $$;
reset role;
set role service_role;
do $$begin
 begin perform public.cgma_assembly_materials_member('10000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000008',clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'verification_required' then raise;end if;end;
 begin perform public.cgma_assembly_2026_verified_rsvp('10000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000008','참석','30000000-0000-4000-8000-000000000001','fixture new owner','01000005678',current_setting('fixture.pubrev')::bigint,clock_timestamp());raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'membership_approval_required' then raise;end if;end;
 insert into public.site_access_requests values('80000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000008','fixture8@example.invalid','cgma','c1b26bcc-05f8-4392-b665-ec5c44008e91','member','pending',null,null);
 begin update public.site_access_requests set status='approved',reviewed_by='10000000-0000-4000-8000-000000000008',reviewed_at=clock_timestamp() where id='80000000-0000-4000-8000-000000000008';raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'officer_required' then raise;end if;end;
 update public.site_access_requests set status='approved',reviewed_by='10000000-0000-4000-8000-000000000001',reviewed_at=clock_timestamp() where id='80000000-0000-4000-8000-000000000008';
end $$;
reset role;
set role authenticated;
do $$declare r jsonb;begin
 r:=public.cgma_new_member_application('read');
 if r->>'accountApproved'<>'true' or r->>'status'<>'pending' or r->>'assemblyRequested'<>'false' then raise exception 'approved account changed event application';end if;
 begin update public.site_access_requests set status='pending' where id='80000000-0000-4000-8000-000000000008';raise exception 'UNEXPECTED_SUCCESS';exception when others then if sqlerrm<>'cgma_review_api_required' then raise;end if;end;
end $$;
reset role;
update public.tenant_members set status='inactive' where user_id='10000000-0000-4000-8000-000000000008';
set role authenticated;
do $$begin if public.cgma_new_member_application('read')->>'accountApproved'<>'false' then raise exception 'revoked membership retained access';end if;end $$;
reset role;
select 'CGMA_INDEPENDENT_ACCOUNT_APPROVAL_TEST_PASS';
