-- CGMA assembly chair's personal speech. No content or account binding in source.
-- The release operator must bind the single explicitly verified chair auth account
-- through the approved protected provisioning path; an empty table fails closed.
create table if not exists private.cgma_assembly_2026_chair_note (
  id integer primary key check (id=1),
  owner_auth_user_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '' check (char_length(body)<=12000),
  revision bigint not null default 0
);
alter table private.cgma_assembly_2026_chair_note enable row level security;
revoke all on private.cgma_assembly_2026_chair_note from public, anon, authenticated;

create or replace function private.cgma_assembly_2026_chair_note_allowed(p_owner uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select auth.uid() is not null and auth.uid()=p_owner and exists (
    select 1 from public.login_identities li
    join public.people pe on pe.id=li.person_id and pe.status='active'
    join public.site_access_registry sr on lower(sr.email)=lower(li.email)
      and sr.tenant_id='c1b26bcc-05f8-4392-b665-ec5c44008e91'::uuid
      and sr.status='active' and sr.role='tenant_admin'
    where li.auth_user_id=auth.uid() and li.status='active' and li.email_verified is true
  )
$$;
revoke all on function private.cgma_assembly_2026_chair_note_allowed(uuid) from public,anon,authenticated;

-- Deliberately separate from the assembly draft, public projection, and all-officer read.
create or replace function public.cgma_assembly_2026_chair_note_read()
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('body',n.body,'revision',n.revision)
  from private.cgma_assembly_2026_chair_note n
  where n.id=1 and private.cgma_assembly_2026_chair_note_allowed(n.owner_auth_user_id)
$$;
revoke all on function public.cgma_assembly_2026_chair_note_read() from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_chair_note_read() to authenticated;

create or replace function public.cgma_assembly_2026_chair_note_save(p_body text,p_revision bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or p_body is null or char_length(p_body)>12000 then
    raise exception 'not_allowed';
  end if;
  update private.cgma_assembly_2026_chair_note n
    set body=p_body,revision=n.revision+1
    where n.id=1 and n.revision=p_revision
      and private.cgma_assembly_2026_chair_note_allowed(n.owner_auth_user_id)
    returning jsonb_build_object('body',n.body,'revision',n.revision) into result;
  if result is null then raise exception 'not_allowed_or_stale'; end if;
  return result;
end $$;
revoke all on function public.cgma_assembly_2026_chair_note_save(text,bigint) from public,anon,authenticated;
grant execute on function public.cgma_assembly_2026_chair_note_save(text,bigint) to authenticated;
