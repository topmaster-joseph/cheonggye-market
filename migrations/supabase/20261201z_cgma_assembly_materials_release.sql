-- CGMA #10460: separate materials release. Run after roster reviewer and verified RSVP migrations.
-- Public RPC never returns reports or financial totals, including direct HTTP callers.
begin;
create table if not exists private.cgma_assembly_materials_release(
 id integer primary key check(id=1),
 published_revision bigint not null,
 approved_by uuid not null,
 approved_at timestamptz not null,
 snapshot jsonb not null
);
alter table private.cgma_assembly_materials_release enable row level security;
revoke all on private.cgma_assembly_materials_release from public,anon,authenticated,service_role;
create or replace function private.cgma_assembly_materials_ready(p_at timestamptz)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(p_at>=timestamptz '2026-12-17 15:00:00+09',false)
$$;
revoke all on function private.cgma_assembly_materials_ready(timestamptz) from public,anon,authenticated,service_role;
create or replace function public.cgma_assembly_materials_publish(p_revision bigint,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.cgma_assembly_2026%rowtype; who uuid:=auth.uid(); c jsonb:=public.cgma_assembly_2026_context(); at timestamptz:=clock_timestamp();
begin
 if c->>'role' is distinct from 'officer' or c->>'chair' is distinct from 'true' or not public.cgma_roster_review_authority() or not exists(
 select 1 from private.cgma_roster_reviewer_bindings b join public.organization_officers o on o.id=b.officer_id
 where b.auth_user_id=who and b.enabled and o.office_key='chair' and o.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid
 ) then raise exception 'chair_required';end if;
 if p_confirm is distinct from true then raise exception 'confirmation_required';end if;
 if not private.cgma_assembly_materials_ready(at) then raise exception 'materials_not_due';end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if s.published is null or p_revision is distinct from (s.published->>'revision')::bigint then raise exception 'stale_revision';end if;
 if jsonb_typeof(s.published->'progress') is distinct from 'array' or jsonb_typeof(s.published->'budgetLines') is distinct from 'array' then raise exception 'materials_not_ready';end if;
 insert into private.cgma_assembly_materials_release(id,published_revision,approved_by,approved_at,snapshot)
 values(1,p_revision,who,at,jsonb_build_object('progress',s.published->'progress','budgetLines',s.published->'budgetLines','budgetTotal',s.published->'budgetTotal'))
 on conflict(id) do update set published_revision=excluded.published_revision,approved_by=excluded.approved_by,approved_at=excluded.approved_at,snapshot=excluded.snapshot;
 insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes) values(who,'site_admin','cgma_assembly_2026','1','publish_materials',jsonb_build_object('publishedRevision',p_revision));
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.cgma_assembly_materials_publish(bigint,boolean) from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_materials_publish(bigint,boolean) to authenticated;
-- Member delivery is deliberately server-only. The trusted broker must recheck
-- the current roster, identity and store immediately before calling this RPC.
create or replace function public.cgma_assembly_materials_member(p_user uuid,p_person uuid,p_verified_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.cgma_assembly_2026%rowtype; m private.cgma_assembly_materials_release%rowtype;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'trusted_server_required';end if;
 if p_verified_at is null or p_verified_at<clock_timestamp()-interval '20 seconds' or p_verified_at>clock_timestamp()+interval '2 seconds' or not exists(
 select 1 from public.login_identities li join public.people pe on pe.id=li.person_id where li.auth_user_id=p_user and li.person_id=p_person and li.status='active' and pe.status='active'
 ) then raise exception 'verification_required';end if;
 select * into strict s from public.cgma_assembly_2026 where id=1;
 if s.published is null then return jsonb_build_object('status','withheld');end if;
 -- The detailed agenda is a member document even after the meeting ends.
 -- Day-of approval applies separately to the progress/financial snapshot.
 select * into m from private.cgma_assembly_materials_release where id=1;
 if not private.cgma_assembly_materials_ready(clock_timestamp()) or m.published_revision is distinct from (s.published->>'revision')::bigint then
   return jsonb_build_object('status','agenda_only','publishedRevision',s.published->'revision','agenda',s.published->'agenda');
 end if;
 return jsonb_build_object('status','released','publishedRevision',m.published_revision,'agenda',s.published->'agenda','materials',m.snapshot);
end $$;
revoke all on function public.cgma_assembly_materials_member(uuid,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_materials_member(uuid,uuid,timestamptz) to service_role;
create or replace function public.cgma_assembly_2026_read()
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); s public.cgma_assembly_2026%rowtype; result jsonb; masked jsonb;
begin
 select * into strict s from public.cgma_assembly_2026 where id=1;
 if c->>'role'='officer' then
  select coalesce(jsonb_object_agg(r.key,case when r.value?'phone' then r.value||jsonb_build_object('phone',left(r.value->>'phone',3)||'****'||right(r.value->>'phone',4)) else r.value end),'{}'::jsonb) into masked from jsonb_each(s.attendance) r;
  result:=jsonb_build_object('role','officer','chair',coalesce((c->>'chair')::boolean,false),'revision',s.revision,'draft',s.draft,'published',s.published,'attendance',masked,'ownAttendance',s.attendance->(c->>'person'));
 else
  result:=jsonb_build_object('role',c->>'role','published',case when s.published is null then null else (select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) from jsonb_each(s.published) p(k,v) where k in ('title','year','edition','date','start','end','venue','venueConfirmed','gift','meal','revision')) end,'attendance',s.attendance->(c->>'person'));
 end if;
 if coalesce((select enabled from private.cgma_assembly_2026_roster_release where id=1),false) then result:=result||'{"rosterParticipationVersion":1}'::jsonb;
 elsif coalesce((select cutover_started from private.cgma_assembly_2026_roster_release where id=1),true) then result:=result||'{"rosterParticipationPaused":true}'::jsonb;end if;
 result:=result||jsonb_build_object('materialsReleaseVersion',2,'materialsDue',private.cgma_assembly_materials_ready(clock_timestamp()),'materialsAvailable',s.published is not null and private.cgma_assembly_materials_ready(clock_timestamp()) and exists(select 1 from private.cgma_assembly_materials_release m where m.id=1 and m.published_revision=(s.published->>'revision')::bigint));
 return result;
end $$;
revoke all on function public.cgma_assembly_2026_read() from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_read() to anon,authenticated;


commit;
