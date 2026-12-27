-- Folio v1.11. Additive. A username can be changed; the old one stays reserved for its owner for 90 days,
-- so nobody else receives files that are meant for them.
create table if not exists public.folio_former_handles (
  handle text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  until timestamptz not null default now()+interval '90 days'
);
alter table public.folio_former_handles enable row level security;
revoke all on public.folio_former_handles from anon,authenticated;

create or replace function public.folio_handle_free(handle text) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and $1 ~ '^[a-z0-9_]{3,30}$'
  and $1 not in ('admin','administrator','folio','help','moderator','security','support','system')
  and not exists(select 1 from public.folio_profiles p where p.handle=$1 and p.user_id<>auth.uid())
  and not exists(select 1 from public.folio_former_handles f where f.handle=$1 and f.user_id<>auth.uid() and f.until>now());
$$;
revoke all on function public.folio_handle_free(text) from public,anon;
grant execute on function public.folio_handle_free(text) to authenticated;

create or replace function public.folio_profile(handle text) returns jsonb language plpgsql security definer set search_path='' as $$
declare before text;
begin
  if auth.uid() is null or $1 !~ '^[a-z0-9_]{3,30}$' then raise exception 'Use 3 to 30 lowercase letters, digits or underscores'; end if;
  perform pg_advisory_xact_lock(hashtext('folio-handle'));
  if not public.folio_handle_free($1) then raise exception 'That username is taken'; end if;
  select p.handle into before from public.folio_profiles p where p.user_id=auth.uid();
  if before is distinct from $1 then
    delete from public.folio_former_handles f where f.handle=$1 or f.until<now();
    if before is not null then insert into public.folio_former_handles(handle,user_id) values(before,auth.uid()); end if;
    -- Nobody can block many names by changing back and forth.
    delete from public.folio_former_handles f where f.user_id=auth.uid() and f.handle not in
      (select g.handle from public.folio_former_handles g where g.user_id=auth.uid() order by g.until desc,g.handle limit 3);
  end if;
  insert into public.folio_profiles(user_id,handle) values(auth.uid(),$1)
  on conflict(user_id) do update set handle=excluded.handle;
  return jsonb_build_object('handle',$1);
exception when unique_violation then raise exception 'That username is taken';
end;$$;

-- Whether this account uses Drive sync, so that another device can switch it on by itself.
alter table public.folio_profiles add column if not exists sync_mode text check (sync_mode in ('all','chosen'));
create or replace function public.folio_sync_choice(choice text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in'; end if;
  update public.folio_profiles p set sync_mode=$1 where p.user_id=auth.uid();
  return jsonb_build_object('ok',true);
end;$$;
revoke all on function public.folio_sync_choice(text) from public,anon;
grant execute on function public.folio_sync_choice(text) to authenticated;
create or replace function public.folio_account_info() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('handle',(select p.handle from public.folio_profiles p where p.user_id=auth.uid()),
 'sync_mode',(select p.sync_mode from public.folio_profiles p where p.user_id=auth.uid()),
 'devices',coalesce((select jsonb_agg(jsonb_build_object('label',d.label,'last_seen',d.last_seen) order by d.last_seen desc) from public.folio_devices d where d.user_id=auth.uid()),'[]'::jsonb));
$$;
