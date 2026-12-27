-- Run once per project, before deploying the drive function. The key encrypts stored Google tokens.
-- The database makes it up and keeps it in its vault. Losing it only means connecting Google Drive again.
do $$ begin
 if not exists(select 1 from vault.secrets where name='folio_token_key') then
  perform vault.create_secret(translate(encode(extensions.gen_random_bytes(32),'base64'),'+/=','-_'),'folio_token_key');
 end if;
end $$;
create or replace function public.folio_token_key() returns text language sql stable security definer set search_path='' as $$
 select s.decrypted_secret from vault.decrypted_secrets s where s.name='folio_token_key';
$$;
revoke all on function public.folio_token_key() from public,anon,authenticated;
grant execute on function public.folio_token_key() to service_role;
