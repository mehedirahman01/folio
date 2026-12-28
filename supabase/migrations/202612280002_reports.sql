-- The Reports page: one account on a list may read, mark and delete reports and add its own notes. Nothing else.
-- The list is empty after this file. An account is added by hand, with Jim's yes: insert into public.folio_admins values('<user id>');
create table if not exists public.folio_admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.folio_admins enable row level security;
revoke all on public.folio_admins from anon,authenticated;
alter table public.folio_feedback add column if not exists own boolean not null default false;

create or replace function public.folio_reports_allowed() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.folio_admins a where a.user_id=auth.uid());
$$;
create or replace function public.folio_reports_only() returns void language plpgsql stable security definer set search_path='' as $$
begin if not public.folio_reports_allowed() then raise exception 'Not available for this account'; end if; end;$$;

-- For the entry in the account: null for everyone else.
create or replace function public.folio_reports_new() returns int language sql stable security definer set search_path='' as $$
  select case when public.folio_reports_allowed() then (select count(*)::int from public.folio_feedback f where f.status='new' and not f.own) end;
$$;
-- Never who sent it, only whether there was an account.
create or replace function public.folio_reports(before_id bigint default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform public.folio_reports_only();
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.id desc) from (
    select f.id,f.created_at,f.kind,f.message,f.details,f.status,f.note,f.own,f.user_id is not null as account,cardinality(f.shots) as shots
    from public.folio_feedback f where before_id is null or f.id<before_id order by f.id desc limit 200) r),'[]');
end;$$;
create or replace function public.folio_report_shots(report_id bigint) returns text[] language plpgsql stable security definer set search_path='' as $$
begin
  perform public.folio_reports_only();
  return (select f.shots from public.folio_feedback f where f.id=report_id);
end;$$;
create or replace function public.folio_report_mark(report_id bigint,new_status text,new_note text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform public.folio_reports_only();
  if new_status is null or new_status not in ('new','planned','done','declined') or length(coalesce(new_note,''))>4000 then raise exception 'This can not be saved'; end if;
  update public.folio_feedback f set status=new_status,note=nullif(trim(new_note),'') where f.id=report_id;
  if not found then raise exception 'This report no longer exists'; end if;
  return jsonb_build_object('ok',true);
end;$$;
create or replace function public.folio_report_add(kind text,message text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform public.folio_reports_only();
  if $1 is null or $1 not in ('problem','idea') or length(coalesce(trim($2),'')) not between 3 and 4000 then raise exception 'Write a few words first'; end if;
  insert into public.folio_feedback(user_id,kind,message,own) values(auth.uid(),$1,trim($2),true);
  return jsonb_build_object('ok',true);
end;$$;
create or replace function public.folio_report_delete(report_id bigint,only_shots boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform public.folio_reports_only();
  if only_shots then update public.folio_feedback f set shots='{}' where f.id=report_id; else delete from public.folio_feedback f where f.id=report_id; end if;
  return jsonb_build_object('ok',true);
end;$$;
-- Against a flood: what came without an account in the last 24 hours and was not looked at yet.
create or replace function public.folio_reports_flood() returns int language plpgsql security definer set search_path='' as $$
declare gone int;
begin
  perform public.folio_reports_only();
  delete from public.folio_feedback f where f.user_id is null and f.status='new' and f.created_at>now()-interval '24 hours';
  get diagnostics gone=row_count; return gone;
end;$$;

-- As before, but own notes stay until they are deleted and do not count as reports.
create or replace function public.folio_send_feedback(kind text,message text,details jsonb default '{}',shots text[] default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); recent int;
begin
  if $1 is null or $1 not in ('problem','idea') or length(coalesce(trim($2),'')) not between 3 and 4000 or $3 is null or length($3::text)>4000 or $4 is null then raise exception 'Write a few words first'; end if;
  if cardinality($4)>3 or exists(select 1 from unnest($4) s where s is null or length(s)>420000 or s !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then raise exception 'A screenshot could not be used'; end if;
  perform pg_advisory_xact_lock(hashtext('folio-feedback'));
  delete from public.folio_feedback f where f.created_at<now()-interval '12 months' and not f.own;
  select count(*) into recent from public.folio_feedback f where f.created_at>now()-interval '24 hours' and f.user_id is not distinct from me and not f.own;
  if recent>=(case when me is null then 60 else 30 end) or (select coalesce(sum(pg_column_size(f.shots)),0) from public.folio_feedback f)>150000000 then raise exception 'Too many reports today. Try again tomorrow'; end if;
  insert into public.folio_feedback(user_id,kind,message,details,shots) values(me,$1,trim($2),$3,$4);
  return jsonb_build_object('ok',true);
end;$$;

revoke all on function public.folio_reports_allowed(),public.folio_reports_only(),public.folio_reports_new(),public.folio_reports(bigint),public.folio_report_shots(bigint),public.folio_report_mark(bigint,text,text),
  public.folio_report_add(text,text),public.folio_report_delete(bigint,boolean),public.folio_reports_flood() from public,anon,authenticated;
grant execute on function public.folio_reports_new(),public.folio_reports(bigint),public.folio_report_shots(bigint),public.folio_report_mark(bigint,text,text),
  public.folio_report_add(text,text),public.folio_report_delete(bigint,boolean),public.folio_reports_flood() to authenticated;
revoke all on function public.folio_send_feedback(text,text,jsonb,text[]) from public;
grant execute on function public.folio_send_feedback(text,text,jsonb,text[]) to anon,authenticated;
