-- Folio v1.16: files are encrypted on the sender's device. The server keeps public device keys and packages it cannot open.
-- Additive. Transfers in the old form are refused from now on; the ones already sent run out within 24 hours.

-- 1. Transfers without a file name or fingerprint. A package is a little larger than the 25 MiB file in it.
alter table public.folio_transfers alter column file_name drop not null;
alter table public.folio_transfers alter column file_hash drop not null;
alter table public.folio_transfers add column if not exists sealed boolean not null default false;
alter table public.folio_transfers drop constraint if exists folio_transfers_file_size_check;
alter table public.folio_transfers add constraint folio_transfers_file_size_check check (file_size between 0 and 27262976);
alter table public.folio_transfers add constraint folio_transfers_sealed_check check (not sealed or (file_name is null and file_hash is null));
update storage.buckets set file_size_limit=27262976 where id='folio-transfers';

-- 2. Every device has its own public keys. They never change for a device: new keys mean a new device.
alter table public.folio_devices add column if not exists seal_key text check (seal_key like 'age1pq1%' and length(seal_key) between 1900 and 2100 and seal_key !~ '[^a-z0-9]');
alter table public.folio_devices add column if not exists sign_key text check (sign_key ~ '^[A-Za-z0-9_-]{43}$');
alter table public.folio_devices add column if not exists removed timestamptz;
-- "This device belongs to me too", signed by another device of the same person. Checked by the devices, not by the server.
create table public.folio_device_confirmations (
  user_id uuid not null,
  device_id uuid not null,
  by_device uuid not null,
  signature text not null check (signature ~ '^[A-Za-z0-9_-]{86}$'),
  primary key(user_id,device_id,by_device),
  foreign key(user_id,device_id) references public.folio_devices(user_id,device_id) on delete cascade,
  foreign key(user_id,by_device) references public.folio_devices(user_id,device_id) on delete cascade
);
alter table public.folio_device_confirmations enable row level security;
revoke all on public.folio_device_confirmations from anon,authenticated;

-- At most 20 devices in use; the last 50 removed ones are remembered, so that they stay removed.
create function public.folio_trim_devices(keep uuid) returns void language sql security definer set search_path='' as $$
 delete from public.folio_devices d where d.user_id=auth.uid() and (
  d.device_id in (select o.device_id from public.folio_devices o where o.user_id=auth.uid() and o.removed is null order by (o.device_id=keep) desc,o.last_seen desc offset 20)
  or d.device_id in (select o.device_id from public.folio_devices o where o.user_id=auth.uid() and o.removed is not null order by o.removed desc offset 50));
$$;
create or replace function public.folio_device_ping(device_id uuid,device_label text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in';end if;
 insert into public.folio_devices(user_id,device_id,label) values(auth.uid(),device_id,device_label)
 on conflict on constraint folio_devices_pkey do update set label=excluded.label,last_seen=now();
 perform public.folio_trim_devices($1);
 return jsonb_build_object('ok',true);
end;$$;
create function public.folio_device_keys(device_id uuid,device_label text,seal_key text,sign_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.folio_devices;
begin
 if auth.uid() is null then raise exception 'Sign in';end if;
 if seal_key is null or sign_key is null then raise exception 'Device keys missing';end if;
 perform pg_advisory_xact_lock(hashtext('folio-devices'),hashtext(auth.uid()::text));
 select * into d from public.folio_devices f where f.user_id=auth.uid() and f.device_id=$1;
 if d.removed is not null then return jsonb_build_object('removed',true);end if;
 if d.seal_key<>$3 or d.sign_key<>$4 then raise exception 'The keys of a device cannot change';end if;
 insert into public.folio_devices(user_id,device_id,label,seal_key,sign_key) values(auth.uid(),$1,$2,$3,$4)
 on conflict on constraint folio_devices_pkey do update set label=excluded.label,last_seen=now(),seal_key=excluded.seal_key,sign_key=excluded.sign_key;
 perform public.folio_trim_devices($1);
 return jsonb_build_object('removed',false);
end;$$;
create function public.folio_confirm_device(device_id uuid,by_device uuid,signature text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if $1=$2 or (select count(*) from public.folio_devices d where d.user_id=auth.uid() and d.device_id in ($1,$2) and d.removed is null and d.sign_key is not null)<>2 then raise exception 'Device not found';end if;
 insert into public.folio_device_confirmations(user_id,device_id,by_device,signature) values(auth.uid(),$1,$2,$3)
 on conflict on constraint folio_device_confirmations_pkey do update set signature=excluded.signature;
 return jsonb_build_object('ok',true);
end;$$;
create function public.folio_remove_device(device_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 update public.folio_devices d set removed=now() where d.user_id=auth.uid() and d.device_id=$1 and d.removed is null;
 if not found then raise exception 'Device not found';end if;
 perform public.folio_trim_devices(null);
 return jsonb_build_object('ok',true);
end;$$;
-- The public part of a person's devices. No names of devices and no times: those are nobody else's business.
create function public.folio_person_devices(person uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',$1,'handle',(select p.handle from public.folio_profiles p where p.user_id=$1),'devices',coalesce((
  select jsonb_agg(jsonb_build_object('id',d.device_id,'seal_key',d.seal_key,'sign_key',d.sign_key,'confirmations',coalesce((
   select jsonb_agg(jsonb_build_object('by',b.sign_key,'signature',c.signature)) from public.folio_device_confirmations c
   join public.folio_devices b on b.user_id=c.user_id and b.device_id=c.by_device where c.user_id=$1 and c.device_id=d.device_id),'[]'::jsonb)) order by d.device_id)
  from public.folio_devices d where d.user_id=$1 and d.removed is null and d.seal_key is not null),'[]'::jsonb));
$$;
create function public.folio_person(handle text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid;
begin
 if auth.uid() is null then raise exception 'Sign in';end if;
 select p.user_id into who from public.folio_profiles p where p.handle=$1;
 if who is null or who=auth.uid() then raise exception 'Recipient not found';end if;
 return public.folio_person_devices(who);
end;$$;
create or replace function public.folio_account_info() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('handle',(select p.handle from public.folio_profiles p where p.user_id=auth.uid()),
 'sync_mode',(select p.sync_mode from public.folio_profiles p where p.user_id=auth.uid()),
 'keys',public.folio_person_devices(auth.uid()),
 'devices',coalesce((select jsonb_agg(jsonb_build_object('id',d.device_id,'label',d.label,'last_seen',d.last_seen) order by d.last_seen desc) from public.folio_devices d where d.user_id=auth.uid() and d.removed is null),'[]'::jsonb));
$$;

-- 3. Links that open without an account. The key is only in the link itself and never reaches the server.
create table public.folio_links (
  id uuid primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  file_size bigint not null check (file_size between 0 and 27262976),
  object_path text unique not null,
  status text not null default 'pending' check (status in ('pending','ready','cancelled')),
  opened integer not null default 0,
  max_opened integer not null check (max_opened between 1 and 10),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on public.folio_links(owner,created_at desc);
create index on public.folio_links(expires_at);
alter table public.folio_links enable row level security;
revoke all on public.folio_links from anon,authenticated;
grant select,delete on public.folio_links to service_role;

-- Transfers and links share one space: room for ten files of 25 MB per person (260 MiB) and 750 MiB in total. Unfinished uploads count in full.
create function public.folio_reserve_space() returns void language plpgsql security definer set search_path='' as $$
declare used bigint; mine bigint;
begin
  perform pg_advisory_xact_lock(hashtext('folio-transfer-quota'));
  if not exists(select 1 from public.folio_profiles p where p.user_id=auth.uid()) then raise exception 'Choose a username first'; end if;
  if (select count(*) from public.folio_transfers t where t.sender=auth.uid() and t.created_at>now()-interval '24 hours')
    +(select count(*) from public.folio_links l where l.owner=auth.uid() and l.created_at>now()-interval '24 hours')>=20 then raise exception 'You can share 20 files a day this way. Try again tomorrow'; end if;
  select coalesce(sum(x.held),0),coalesce(sum(x.held) filter(where x.who=auth.uid()),0) into used,mine from (
    select t.sender as who,case when t.status in ('ready','received','declined') then t.file_size else 27262976 end as held from public.folio_transfers t
    union all select l.owner,case when l.status='ready' then l.file_size else 27262976 end from public.folio_links l) x;
  if mine+27262976>272629760 then raise exception 'Your transfer space is full. It frees up within a day or two'; end if;
  if used+27262976>786432000 then raise exception 'Shared transfer space is full. Try again later'; end if;
end;$$;

create or replace function public.folio_begin_transfer(recipient_handle text,file_name text,file_size bigint,file_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
begin raise exception 'Update Folio first: close it completely and open it again. Files are now encrypted before they are sent';end;$$;
create function public.folio_begin_sealed(transfer_id uuid,recipient_handle text,file_size bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare dest uuid; obj text;
begin
  if auth.uid() is null then raise exception 'Sign in'; end if;
  perform public.folio_reserve_space();
  select p.user_id into dest from public.folio_profiles p where p.handle=recipient_handle;
  if dest is null or dest=auth.uid() then raise exception 'Recipient not found'; end if;
  obj:=auth.uid()::text||'/'||transfer_id::text;
  insert into public.folio_transfers(id,sender,recipient,file_size,object_path,sealed) values($1,auth.uid(),dest,$3,obj,true);
  return jsonb_build_object('id',transfer_id,'object_path',obj);
end;$$;
create or replace function public.folio_transfers() returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (
 select t.id,coalesce(t.file_name,'Encrypted file') as file_name,t.sealed,t.file_size,t.status,t.created_at,t.expires_at,
 case when t.sender=auth.uid() then 'sent' else 'received' end as direction,
 p.handle as peer
 from public.folio_transfers t left join public.folio_profiles p on p.user_id=case when t.sender=auth.uid() then t.recipient else t.sender end
 where t.sender=auth.uid() or (t.recipient=auth.uid() and t.status<>'pending')
 order by t.created_at desc limit 100) x;
$$;
create or replace function public.folio_receive_transfer(transfer_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.folio_transfers;
begin
 select * into t from public.folio_transfers f where f.id=transfer_id and f.recipient=auth.uid() and f.status in ('ready','received') and f.expires_at>now();
 if not found then raise exception 'Transfer unavailable'; end if;
 if t.sealed then raise exception 'Update Folio to open this file: close it completely and open it again'; end if;
 return jsonb_build_object('id',t.id,'file_name',t.file_name,'file_hash',t.file_hash,'file_size',t.file_size,'object_path',t.object_path);
end;$$;
create function public.folio_receive_sealed(transfer_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.folio_transfers;
begin
 select * into t from public.folio_transfers f where f.id=transfer_id and f.recipient=auth.uid() and f.status in ('ready','received') and f.expires_at>now();
 if not found then raise exception 'This file is no longer available'; end if;
 if not t.sealed then raise exception 'This file was sent with an older Folio and is not encrypted. Ask for it to be sent again'; end if;
 return jsonb_build_object('id',t.id,'file_size',t.file_size,'object_path',t.object_path,'from',public.folio_person_devices(t.sender));
end;$$;

create function public.folio_begin_link(link_id uuid,file_size bigint,hours integer,max_opened integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare obj text;
begin
  if auth.uid() is null then raise exception 'Sign in'; end if;
  if hours is null or hours not in (1,24,48) then raise exception 'Choose 1, 24 or 48 hours'; end if;
  perform public.folio_reserve_space();
  obj:=auth.uid()::text||'/link-'||link_id::text;
  insert into public.folio_links(id,owner,file_size,object_path,max_opened,expires_at) values($1,auth.uid(),$2,obj,$4,now()+make_interval(hours=>$3));
  return jsonb_build_object('id',link_id,'object_path',obj);
end;$$;
create function public.folio_finish_link(link_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare until timestamptz;
begin
  update public.folio_links l set status='ready' where l.id=link_id and l.owner=auth.uid() and l.status='pending' and l.expires_at>now()
   and exists(select 1 from storage.objects o where o.bucket_id='folio-transfers' and o.name=l.object_path and (o.metadata->>'size')::bigint=l.file_size) returning l.expires_at into until;
  if not found then raise exception 'Upload incomplete or not authorized'; end if;
  return jsonb_build_object('id',link_id,'expires_at',until);
end;$$;
create function public.folio_links() returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'file_size',l.file_size,'opened',l.opened,'max_opened',l.max_opened,'expires_at',l.expires_at) order by l.created_at desc),'[]'::jsonb)
 from public.folio_links l where l.owner=auth.uid() and l.status='ready' and l.expires_at>now();
$$;
create function public.folio_cancel_link(link_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare obj text;
begin update public.folio_links l set status='cancelled',expires_at=least(l.expires_at,now()) where l.id=link_id and l.owner=auth.uid() returning l.object_path into obj;
 if not found then raise exception 'Link not found';end if;return jsonb_build_object('object_path',obj);end;$$;
-- Only for the server function "link", which hands out an address that works for a minute. After the last time the package goes with the next cleanup.
create function public.folio_open_link(link_id uuid) returns text language sql security definer set search_path='' as $$
 update public.folio_links l set opened=l.opened+1,expires_at=case when l.opened+1>=l.max_opened then least(l.expires_at,now()+interval '10 minutes') else l.expires_at end
 where l.id=link_id and l.status='ready' and l.expires_at>now() and l.opened<l.max_opened returning l.object_path;
$$;

create or replace function public.folio_storage_allowed(obj text,op text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.folio_transfers t where t.object_path=obj and (
 (op='insert' and t.sealed and t.sender=auth.uid() and t.status='pending' and t.expires_at>now()) or
 (op='read' and ((t.recipient=auth.uid() and t.status in ('ready','received') and t.expires_at>now()) or t.sender=auth.uid())) or
 (op='delete' and t.sender=auth.uid() and t.status='cancelled')))
 or exists(select 1 from public.folio_links l where l.object_path=obj and l.owner=auth.uid() and (
 (op='insert' and l.status='pending' and l.expires_at>now()) or op='read' or (op='delete' and l.status='cancelled')));
$$;

revoke all on function public.folio_trim_devices(uuid),public.folio_person_devices(uuid),public.folio_reserve_space(),public.folio_open_link(uuid) from public,anon,authenticated;
grant execute on function public.folio_open_link(uuid) to service_role;
revoke all on function public.folio_device_keys(uuid,text,text,text),public.folio_confirm_device(uuid,uuid,text),public.folio_remove_device(uuid),public.folio_person(text),public.folio_begin_sealed(uuid,text,bigint),public.folio_receive_sealed(uuid),
 public.folio_begin_link(uuid,bigint,integer,integer),public.folio_finish_link(uuid),public.folio_links(),public.folio_cancel_link(uuid) from public,anon;
grant execute on function public.folio_device_keys(uuid,text,text,text),public.folio_confirm_device(uuid,uuid,text),public.folio_remove_device(uuid),public.folio_person(text),public.folio_begin_sealed(uuid,text,bigint),public.folio_receive_sealed(uuid),
 public.folio_begin_link(uuid,bigint,integer,integer),public.folio_finish_link(uuid),public.folio_links(),public.folio_cancel_link(uuid) to authenticated;
