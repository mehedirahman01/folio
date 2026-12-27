-- Apply only to a new dedicated Folio project. No service role key in the desktop app.
create table public.folio_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9_]{3,30}$')
);
create table public.folio_transfers (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  file_name text not null check (length(file_name) between 1 and 240),
  file_size bigint not null check (file_size between 0 and 26214400),
  file_hash text not null check (file_hash ~ '^[a-f0-9]{64}$'),
  object_path text unique not null,
  status text not null default 'pending' check(status in ('pending','ready','received','declined','cancelled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '24 hours'
);
create index on public.folio_transfers(sender,created_at desc);
create index on public.folio_transfers(recipient,created_at desc);
create table public.folio_drive_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sealed_token text not null,
  connection_id uuid not null default gen_random_uuid()
);
create table public.folio_oauth_states (
  state_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  verifier text not null, expires_at timestamptz not null
);
alter table public.folio_profiles enable row level security;
alter table public.folio_transfers enable row level security;
alter table public.folio_drive_connections enable row level security;
alter table public.folio_oauth_states enable row level security;
revoke all on public.folio_profiles,public.folio_transfers,public.folio_drive_connections,public.folio_oauth_states from anon,authenticated;
grant all on public.folio_drive_connections,public.folio_oauth_states to service_role;
-- All user-facing access is via narrowly scoped, explicitly authorized RPC functions.
create function public.folio_profile(handle text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or handle !~ '^[a-z0-9_]{3,30}$' then raise exception 'Invalid username'; end if;
  insert into public.folio_profiles(user_id,handle) values(auth.uid(),handle)
  on conflict(user_id) do update set handle=excluded.handle;
  return jsonb_build_object('handle',handle);
end;$$;
create function public.folio_begin_transfer(recipient_handle text,file_name text,file_size bigint,file_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare dest uuid; tid uuid:=gen_random_uuid(); obj text;
begin
  if auth.uid() is null then raise exception 'Sign in'; end if;
  -- Serialize transfers per sender and cap usage, including unfinished uploads.
  perform pg_advisory_xact_lock(hashtext('folio-transfer-quota'));
  if (select count(*) from public.folio_transfers t)>=16 then raise exception 'Transfer hosting capacity reached';end if;
  if not exists(select 1 from public.folio_profiles p where p.user_id=auth.uid()) then raise exception 'Choose username first'; end if;
  select p.user_id into dest from public.folio_profiles p where p.handle=recipient_handle;
  if dest is null or dest=auth.uid() then raise exception 'Recipient unavailable'; end if;
  if (select count(*) from public.folio_transfers t where t.sender=auth.uid() and t.created_at>now()-interval '24 hours')>=10 then raise exception 'Daily transfer limit'; end if;
  obj:=auth.uid()::text||'/'||tid::text;
  insert into public.folio_transfers(id,sender,recipient,file_name,file_size,file_hash,object_path)
  values(tid,auth.uid(),dest,file_name,file_size,file_hash,obj);
  return jsonb_build_object('id',tid,'object_path',obj);
end;$$;
create function public.folio_finish_transfer(transfer_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  update public.folio_transfers t set status='ready' where t.id=transfer_id and t.sender=auth.uid() and t.status='pending' and t.expires_at>now()
   and exists(select 1 from storage.objects o where o.bucket_id='folio-transfers' and o.name=t.object_path and (o.metadata->>'size')::bigint=t.file_size);
  if not found then raise exception 'Upload incomplete or not authorized'; end if;
  return jsonb_build_object('id',transfer_id,'status','ready');
end;$$;
create function public.folio_transfers() returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (
 select t.id,t.file_name,t.file_size,t.status,t.created_at,t.expires_at,
 case when t.sender=auth.uid() then 'sent' else 'received' end as direction,
 p.handle as peer
 from public.folio_transfers t left join public.folio_profiles p on p.user_id=case when t.sender=auth.uid() then t.recipient else t.sender end
 where t.sender=auth.uid() or (t.recipient=auth.uid() and t.status<>'pending')
 order by t.created_at desc limit 100) x;
$$;
create function public.folio_receive_transfer(transfer_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.folio_transfers;
begin
 select * into t from public.folio_transfers f where f.id=transfer_id and f.recipient=auth.uid() and f.status in ('ready','received') and f.expires_at>now();
 if not found then raise exception 'Transfer unavailable'; end if;
 return jsonb_build_object('id',t.id,'file_name',t.file_name,'file_hash',t.file_hash,'file_size',t.file_size,'object_path',t.object_path);
end;$$;
create function public.folio_mark_received(transfer_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin update public.folio_transfers set status='received' where id=transfer_id and recipient=auth.uid() and status in ('ready','received') and expires_at>now();
 if not found then raise exception 'Transfer unavailable'; end if;return jsonb_build_object('ok',true);end;$$;
create function public.folio_decline_transfer(transfer_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin update public.folio_transfers set status='declined' where id=transfer_id and recipient=auth.uid() and status='ready';
 if not found then raise exception 'Transfer unavailable';end if;return jsonb_build_object('ok',true);end;$$;
create function public.folio_cancel_transfer(transfer_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare obj text;
begin update public.folio_transfers set status='cancelled' where id=transfer_id and sender=auth.uid() returning object_path into obj;
 if not found then raise exception 'Transfer unavailable';end if;return jsonb_build_object('object_path',obj);end;$$;
-- Narrow storage ACL helpers; no exposed table or unrestricted storage listing.
create function public.folio_storage_allowed(obj text,op text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.folio_transfers t where t.object_path=obj and (
 (op='insert' and t.sender=auth.uid() and t.status='pending' and t.expires_at>now()) or
 (op='read' and ((t.recipient=auth.uid() and t.status in ('ready','received') and t.expires_at>now()) or t.sender=auth.uid())) or
 (op='delete' and t.sender=auth.uid() and t.status='cancelled')));
$$;
insert into storage.buckets(id,name,public,file_size_limit) values('folio-transfers','folio-transfers',false,26214400);
create policy folio_transfer_insert on storage.objects for insert to authenticated with check(bucket_id='folio-transfers' and public.folio_storage_allowed(name,'insert'));
create policy folio_transfer_read on storage.objects for select to authenticated using(bucket_id='folio-transfers' and public.folio_storage_allowed(name,'read'));
create policy folio_transfer_delete on storage.objects for delete to authenticated using(bucket_id='folio-transfers' and public.folio_storage_allowed(name,'delete'));
do $$ declare r record; begin
 for r in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'folio_%'
 loop execute format('revoke all on function %s from public,anon',r.signature);execute format('grant execute on function %s to authenticated',r.signature);end loop;
end $$;
grant select on public.folio_transfers to service_role;
grant delete on public.folio_transfers to service_role;
create table public.folio_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  label text not null check(length(label) between 1 and 100),
  last_seen timestamptz not null default now(),
  primary key(user_id,device_id)
);
alter table public.folio_devices enable row level security;
revoke all on public.folio_devices from authenticated,anon;
create function public.folio_device_ping(device_id uuid,device_label text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in';end if;
 insert into public.folio_devices(user_id,device_id,label) values(auth.uid(),device_id,device_label)
 on conflict on constraint folio_devices_pkey do update set label=excluded.label,last_seen=now();
 return jsonb_build_object('ok',true);
end;$$;
create function public.folio_account_info() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('handle',(select p.handle from public.folio_profiles p where p.user_id=auth.uid()),
 'devices',coalesce((select jsonb_agg(jsonb_build_object('label',d.label,'last_seen',d.last_seen) order by d.last_seen desc) from public.folio_devices d where d.user_id=auth.uid()),'[]'::jsonb));
$$;
revoke all on function public.folio_device_ping(uuid,text),public.folio_account_info() from public,anon;
grant execute on function public.folio_device_ping(uuid,text),public.folio_account_info() to authenticated;
