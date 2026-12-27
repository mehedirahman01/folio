-- Folio v1.11. Additive. Problem reports and wishes, with or without an account. Nobody can read them through the API.
create table if not exists public.folio_feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete cascade,
  kind text not null check (kind in ('problem','idea')),
  message text not null check (length(message) between 3 and 4000),
  details jsonb not null default '{}' check (length(details::text)<=4000),
  shots text[] not null default '{}',
  status text not null default 'new' check (status in ('new','planned','done','declined')),
  note text
);
alter table public.folio_feedback enable row level security;
revoke all on public.folio_feedback from anon,authenticated;
create index if not exists folio_feedback_time on public.folio_feedback(created_at);

create or replace function public.folio_send_feedback(kind text,message text,details jsonb default '{}',shots text[] default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); recent int;
begin
  if $1 is null or $1 not in ('problem','idea') or length(coalesce(trim($2),'')) not between 3 and 4000 or $3 is null or length($3::text)>4000 or $4 is null then raise exception 'Write a few words first'; end if;
  if cardinality($4)>3 or exists(select 1 from unnest($4) s where s is null or length(s)>420000 or s !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then raise exception 'A screenshot could not be used'; end if;
  perform pg_advisory_xact_lock(hashtext('folio-feedback'));
  delete from public.folio_feedback f where f.created_at<now()-interval '12 months';
  select count(*) into recent from public.folio_feedback f where f.created_at>now()-interval '24 hours' and f.user_id is not distinct from me;
  if recent>=(case when me is null then 60 else 30 end) or (select coalesce(sum(pg_column_size(f.shots)),0) from public.folio_feedback f)>150000000 then raise exception 'Too many reports today. Try again tomorrow'; end if;
  insert into public.folio_feedback(user_id,kind,message,details,shots) values(me,$1,trim($2),$3,$4);
  return jsonb_build_object('ok',true);
end;$$;
revoke all on function public.folio_send_feedback(text,text,jsonb,text[]) from public;
grant execute on function public.folio_send_feedback(text,text,jsonb,text[]) to anon,authenticated;
