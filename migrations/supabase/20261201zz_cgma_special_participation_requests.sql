-- Candidate #10460: requests from delegates or prospective same-day members.
-- A pending request is NOT membership, attendance, voting or gift eligibility.
-- No hosted data or existing participation records are changed by this migration.
begin;
create table if not exists private.cgma_assembly_2026_special_requests(
 person_id uuid primary key references public.people(id),
 auth_user_id uuid not null,
 store_id uuid not null references public.stores(id),
 kind text not null check(kind in ('proxy','same_day_member')),
 name text not null check(char_length(name) between 1 and 100),
 phone text not null check(phone ~ '^0[0-9]{8,10}$'),
 status text not null default 'pending' check(status in ('pending','withdrawn')),
 version bigint not null default 1,
 published_revision bigint not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table private.cgma_assembly_2026_special_requests enable row level security;
revoke all on private.cgma_assembly_2026_special_requests from public,anon,authenticated,service_role;
create or replace function private.cgma_assembly_special_open(p_at timestamptz)
returns boolean language sql immutable set search_path='' as $$ select coalesce(p_at<timestamptz '2026-12-17 16:00:00+09',false) $$;
revoke all on function private.cgma_assembly_special_open(timestamptz) from public,anon,authenticated,service_role;
create or replace function public.cgma_assembly_2026_special_request(p_action text,p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb:=public.cgma_assembly_2026_context(); u uuid:=auth.uid(); who uuid; s public.cgma_assembly_2026%rowtype; old private.cgma_assembly_2026_special_requests%rowtype; shop uuid; name text; phone text; kind text; at timestamptz:=clock_timestamp();
begin
 if u is null or c->>'person' is null then raise exception 'identity_required';end if;
 who:=(c->>'person')::uuid;
 if not exists(select 1 from public.login_identities li join public.people pe on pe.id=li.person_id where li.auth_user_id=u and li.person_id=who and li.status='active' and pe.status='active') then raise exception 'identity_required';end if;
 if p_action='stores' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',shops.id,'name',shops.name) order by shops.name,shops.id) from (select st.id,st.name from public.stores st where st.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and st.is_published order by st.name,st.id limit 500) shops),'[]'::jsonb);
 end if;
 if p_action='read' then
  select * into old from private.cgma_assembly_2026_special_requests where person_id=who;
  if not found then return jsonb_build_object('status','none');end if;
  return jsonb_build_object('status',old.status,'version',old.version,'storeId',old.store_id,'kind',old.kind,'name',old.name,'phone',old.phone);
 end if;
 if p is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>4096 then raise exception 'invalid_input';end if;
 select * into strict s from public.cgma_assembly_2026 where id=1 for update;
 if not coalesce((select enabled from private.cgma_assembly_2026_roster_release where id=1),false) then raise exception 'verified_rsvp_unavailable';end if;
 if s.published is null or p->'publishedRevision' is distinct from s.published->'revision' then raise exception 'stale_revision';end if;
 if not private.cgma_assembly_special_open(at) then raise exception 'application_closed';end if;
 select * into old from private.cgma_assembly_2026_special_requests where person_id=who for update;
 if old.person_id is not null and (p->'version' is distinct from to_jsonb(old.version)) then raise exception 'stale_request';end if;
 if old.person_id is null and p?'version' then raise exception 'stale_request';end if;
 if p_action='withdraw' then
  if old.person_id is null or old.status<>'pending' then raise exception 'invalid_request';end if;
  update private.cgma_assembly_2026_special_requests set status='withdrawn',version=version+1,updated_at=at where person_id=who;
  return jsonb_build_object('status','withdrawn');
 end if;
 if p_action<>'submit' or p->'consent' is distinct from 'true'::jsonb then raise exception 'invalid_input';end if;
 if old.person_id is not null and old.updated_at>at-interval '30 seconds' then raise exception 'retry_later';end if;
 if s.attendance->who::text->>'choice'='참석' then raise exception 'already_registered';end if;
 kind:=p->>'kind';name:=btrim(coalesce(p->>'name',''));phone:=coalesce(p->>'phone','');
 if kind is null or kind not in ('proxy','same_day_member') or char_length(name) not between 1 and 100 or phone !~ '^0[0-9]{8,10}$' or coalesce(p->>'storeId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'invalid_input';end if;
 shop:=(p->>'storeId')::uuid;
 if not exists(select 1 from public.stores where id=shop and tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid and is_published) then raise exception 'store_not_eligible';end if;
 insert into private.cgma_assembly_2026_special_requests(person_id,auth_user_id,store_id,kind,name,phone,published_revision)
 values(who,u,shop,kind,name,phone,(s.published->>'revision')::bigint)
 on conflict(person_id) do update set auth_user_id=excluded.auth_user_id,store_id=excluded.store_id,kind=excluded.kind,name=excluded.name,phone=excluded.phone,status='pending',version=private.cgma_assembly_2026_special_requests.version+1,published_revision=excluded.published_revision,updated_at=at;
 return jsonb_build_object('status','pending');
end $$;
revoke all on function public.cgma_assembly_2026_special_request(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_2026_special_request(text,jsonb) to authenticated;
-- Only an explicitly bound current reviewer can see pending requests. No phone plaintext.
create or replace function public.cgma_assembly_2026_special_queue()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.cgma_roster_review_authority() then raise exception 'officer_required';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('personId',q.person_id,'version',q.version,'kind',q.kind,'storeId',q.store_id,'store',st.name,'name',q.name,'phoneMasked',left(q.phone,3)||'****'||right(q.phone,4),'status',q.status) order by q.updated_at desc) from (select * from private.cgma_assembly_2026_special_requests where status='pending' order by updated_at desc limit 100) q join public.stores st on st.id=q.store_id),'[]'::jsonb);
end $$;
revoke all on function public.cgma_assembly_2026_special_queue() from public,anon,authenticated,service_role;
grant execute on function public.cgma_assembly_2026_special_queue() to authenticated;
commit;
