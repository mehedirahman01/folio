-- Three independent accounts plus a signed-out visitor. Any failed expectation aborts the run.
insert into auth.users select ('00000000-0000-0000-0000-00000000000'||i)::uuid,'u'||i from generate_series(1,5)i;
create procedure public.act(i int) language plpgsql as $$begin perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000'||i,false);end$$;
create function public.refused(q text) returns text language plpgsql as $$begin execute q;return null;exception when others then return sqlerrm;end$$;
create function public.expect(ok boolean,what text) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAILED: %',what;end if;raise notice 'ok  %',what;end$$;
grant execute on procedure public.act(int) to authenticated;grant execute on function public.expect(boolean,text) to authenticated;grant execute on function public.refused(text) to authenticated;
select expect((select bool_and(not has_function_privilege('anon',p.oid,'execute')) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'folio%' and p.proname<>'folio_send_feedback'),'signed-out visitors cannot call any Folio function except to send a report') \g /dev/null
select expect((select bool_and(c.relrowsecurity) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'),'row level security is on for every table') \g /dev/null
set role authenticated;
call act(1);select folio_profile('alice') \g /dev/null
call act(2);select folio_profile('bob') \g /dev/null
call act(3);select folio_profile('carol') \g /dev/null
select expect(refused($$select folio_profile('bob')$$)='That username is taken','a username cannot be taken twice') \g /dev/null
call act(1);
select folio_begin_transfer('bob','a.pdf',10,repeat('a',64)) t \gset
select (:'t'::jsonb)->>'id' id,(:'t'::jsonb)->>'object_path' p \gset
call act(3);
select expect(refused(format($$insert into storage.objects(bucket_id,name,metadata) values('folio-transfers',%L,'{"size":10}')$$,:'p')) like '%row-level security%','a third account cannot upload into the slot') \g /dev/null
call act(1);
select expect(refused(format($$select folio_finish_transfer(%L)$$,:'id')) is not null,'a transfer cannot finish before its upload') \g /dev/null
insert into storage.objects(bucket_id,name,metadata) values('folio-transfers',:'p','{"size":10}');
call act(2);select expect((select count(*)=0 from storage.objects),'the recipient cannot read an unfinished upload') \g /dev/null
select expect(refused(format($$select folio_finish_transfer(%L)$$,:'id')) is not null,'the recipient cannot finish a transfer') \g /dev/null
call act(1);select folio_finish_transfer(:'id') \g /dev/null
call act(2);select expect((select count(*)=1 from storage.objects),'the recipient can read a finished transfer') \g /dev/null
call act(3);
select expect((select count(*)=0 from storage.objects),'a third account cannot read the file') \g /dev/null
select expect(folio_transfers()='[]','a third account does not see the transfer') \g /dev/null
select expect(refused(format($$select folio_receive_transfer(%L)$$,:'id')) is not null and refused(format($$select folio_mark_received(%L)$$,:'id')) is not null and refused(format($$select folio_decline_transfer(%L)$$,:'id')) is not null and refused(format($$select folio_cancel_transfer(%L)$$,:'id')) is not null,'a third account cannot receive, decline or cancel it') \g /dev/null
select bool_and(refused('select * from '||x) like 'permission denied%') d from unnest(array['folio_feedback','folio_former_handles','folio_transfers','folio_profiles','folio_devices','folio_drive_connections','folio_oauth_states']) x \gset
select expect(:'d','tables cannot be read directly') \g /dev/null
call act(2);delete from storage.objects;call act(1);select expect((select count(*)=1 from storage.objects),'the recipient cannot delete the file') \g /dev/null
select folio_cancel_transfer(:'id') \g /dev/null
call act(2);select expect((select count(*)=0 from storage.objects),'revoking stops further reads') \g /dev/null
call act(1);select count(folio_begin_transfer('bob','f',1,repeat('a',64))) from generate_series(1,9) \g /dev/null
select expect(refused($$select folio_begin_transfer('bob','f',1,repeat('a',64))$$) like 'Your transfer space is full%','one sender is limited to 250 MiB') \g /dev/null
call act(2);select expect(refused($$select folio_begin_transfer('alice','f',1,repeat('a',64))$$) is null,'one full sender does not block others') \g /dev/null
call act(3);select count(folio_begin_transfer('bob','f',1,repeat('a',64))) from generate_series(1,10) \g /dev/null
call act(4);select folio_profile('dave') \g /dev/null
select count(refused($$select folio_begin_transfer('bob','f',1,repeat('a',64))$$)) from generate_series(1,10) \g /dev/null
call act(2);select expect(refused($$select folio_begin_transfer('alice','f',1,repeat('a',64))$$) like 'Shared transfer space%','total storage stays under 750 MiB') \g /dev/null
select count(folio_device_ping(gen_random_uuid(),'x')) from generate_series(1,60) \g /dev/null
select expect(jsonb_array_length(folio_account_info()->'devices')=20,'an account keeps at most 20 devices') \g /dev/null
call act(5);select expect(refused($$select folio_profile('admin')$$)='That username is taken' and not folio_handle_free('admin') and not folio_handle_free('bob') and folio_handle_free('erin'),'the check tells which usernames are free') \g /dev/null
call act(1);select folio_profile('alice2') \g /dev/null
call act(5);select expect(refused($$select folio_profile('alice')$$)='That username is taken' and not folio_handle_free('alice'),'a former username stays reserved') \g /dev/null
call act(1);select folio_profile('alice') \g /dev/null
select expect(folio_account_info()->>'handle'='alice','its owner can take it back') \g /dev/null
select folio_profile('a_'||i) from generate_series(1,9)i \g /dev/null
reset role;
select expect((select count(*)=3 from public.folio_former_handles),'an account reserves at most three former names') \g /dev/null
set role anon;select set_config('request.jwt.claim.sub','',false) \g /dev/null
select expect((folio_send_feedback('idea','More colours','{"version":"1.11"}','{}')->>'ok')::boolean,'a visitor can send a report') \g /dev/null
select expect(refused($$select folio_send_feedback('idea','x','{}','{}')$$) is not null and refused($$select folio_send_feedback('idea','long enough','{}',array['data:text/html;base64,AAAA'])$$)='A screenshot could not be used' and refused('select * from folio_feedback') like 'permission denied%','empty reports, other files and reading are refused') \g /dev/null
select count(refused($$select folio_send_feedback('idea','again','{}','{}')$$)) from generate_series(1,70) \g /dev/null
select expect(refused($$select folio_send_feedback('idea','again','{}','{}')$$) like 'Too many%','reports without an account are limited') \g /dev/null
reset role;set role authenticated;call act(2);select expect((folio_send_feedback('problem','It stops')->>'ok')::boolean and (folio_sync_choice('chosen')->>'ok')::boolean and folio_account_info()->>'sync_mode'='chosen','accounts still can, and remember their choice about sync') \g /dev/null
reset role;
