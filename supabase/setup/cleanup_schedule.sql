-- Run once per project, after the migrations and after deploying the cleanup function. Replace PROJECT-REF.
-- The database makes up the secret and keeps it in its vault: nobody has to see, copy or store it.
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$ begin
 if not exists(select 1 from vault.secrets where name='folio_cleanup_secret') then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'folio_cleanup_secret');
 end if;
end $$;
create or replace function public.folio_cleanup_authorized(candidate text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from vault.decrypted_secrets s where s.name='folio_cleanup_secret' and length(s.decrypted_secret)>=32 and s.decrypted_secret=candidate);
$$;
revoke all on function public.folio_cleanup_authorized(text) from public,anon,authenticated;
grant execute on function public.folio_cleanup_authorized(text) to service_role;
select cron.schedule('folio-cleanup','17 * * * *',$job$
 select net.http_post(url:='https://PROJECT-REF.supabase.co/functions/v1/cleanup',
  headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='folio_cleanup_secret')))
$job$);
