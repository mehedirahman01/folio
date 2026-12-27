-- Folio v1.3. Additive: no table is dropped and no stored data is changed.
-- 1. Drive linking returns to the web app, which must finish it while signed in as the same user.
alter table public.folio_oauth_states add column if not exists return_origin text;

create or replace function public.folio_profile(handle text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or handle !~ '^[a-z0-9_]{3,30}$' then raise exception 'Use 3 to 30 lowercase letters, digits or underscores'; end if;
  insert into public.folio_profiles(user_id,handle) values(auth.uid(),handle)
  on conflict(user_id) do update set handle=excluded.handle;
  return jsonb_build_object('handle',handle);
exception when unique_violation then raise exception 'That username is taken';
end;$$;

-- 2. Capacity is measured in bytes instead of one 16-row limit shared by everyone.
-- Unfinished and cancelled uploads count at the 25 MiB maximum until cleanup removes them.
create or replace function public.folio_begin_transfer(recipient_handle text,file_name text,file_size bigint,file_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare dest uuid; tid uuid:=gen_random_uuid(); obj text; used bigint; mine bigint;
begin
  if auth.uid() is null then raise exception 'Sign in'; end if;
  perform pg_advisory_xact_lock(hashtext('folio-transfer-quota'));
  if not exists(select 1 from public.folio_profiles p where p.user_id=auth.uid()) then raise exception 'Choose a username first'; end if;
  select p.user_id into dest from public.folio_profiles p where p.handle=recipient_handle;
  if dest is null or dest=auth.uid() then raise exception 'Recipient not found'; end if;
  if (select count(*) from public.folio_transfers t where t.sender=auth.uid() and t.created_at>now()-interval '24 hours')>=20 then raise exception 'Daily limit of 20 transfers reached'; end if;
  select coalesce(sum(x.held),0),coalesce(sum(x.held) filter(where x.sender=auth.uid()),0) into used,mine
    from (select t.sender,case when t.status in ('ready','received','declined') then t.file_size else 26214400 end as held from public.folio_transfers t) x;
  if mine+26214400>262144000 then raise exception 'Your transfer space is full. It frees up within 24 hours'; end if;
  if used+26214400>786432000 then raise exception 'Shared transfer space is full. Try again later'; end if;
  obj:=auth.uid()::text||'/'||tid::text;
  insert into public.folio_transfers(id,sender,recipient,file_name,file_size,file_hash,object_path)
  values(tid,auth.uid(),dest,file_name,file_size,file_hash,obj);
  return jsonb_build_object('id',tid,'object_path',obj);
end;$$;

-- 3. Keep the 20 most recently used devices per account.
create or replace function public.folio_device_ping(device_id uuid,device_label text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in';end if;
 insert into public.folio_devices(user_id,device_id,label) values(auth.uid(),device_id,device_label)
 on conflict on constraint folio_devices_pkey do update set label=excluded.label,last_seen=now();
 delete from public.folio_devices d where d.user_id=auth.uid() and d.device_id in
  (select o.device_id from public.folio_devices o where o.user_id=auth.uid() order by o.last_seen desc,(o.device_id=folio_device_ping.device_id) desc offset 20);
 return jsonb_build_object('ok',true);
end;$$;
