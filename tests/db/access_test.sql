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
select expect(refused($$select folio_begin_transfer('bob','a.pdf',10,repeat('a',64))$$) like 'Update Folio first%','a transfer in the old, readable form is refused') \g /dev/null
select folio_begin_sealed(gen_random_uuid(),'bob',10) t \gset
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
select expect(refused(format($$select folio_receive_transfer(%L)$$,:'id')) like 'Update Folio%' and folio_receive_sealed(:'id')->'from'->>'handle'='alice' and folio_receive_sealed(:'id')->>'object_path'=:'p','an older Folio is told to update; the new one learns who sent it') \g /dev/null
select expect(folio_transfers()->0->>'file_name'='Encrypted file' and (folio_transfers()->0->>'sealed')::boolean,'the server knows no file name') \g /dev/null
call act(3);
select expect((select count(*)=0 from storage.objects),'a third account cannot read the file') \g /dev/null
select expect(folio_transfers()='[]','a third account does not see the transfer') \g /dev/null
select expect(refused(format($$select folio_receive_transfer(%L)$$,:'id')) is not null and refused(format($$select folio_receive_sealed(%L)$$,:'id')) is not null and refused(format($$select folio_mark_received(%L)$$,:'id')) is not null and refused(format($$select folio_decline_transfer(%L)$$,:'id')) is not null and refused(format($$select folio_cancel_transfer(%L)$$,:'id')) is not null,'a third account cannot receive, decline or cancel it') \g /dev/null
select bool_and(refused('select * from '||x) like 'permission denied%') d from unnest(array['folio_feedback','folio_links','folio_device_confirmations','folio_former_handles','folio_transfers','folio_profiles','folio_devices','folio_drive_connections','folio_oauth_states']) x \gset
select expect(:'d','tables cannot be read directly') \g /dev/null
call act(2);delete from storage.objects;call act(1);select expect((select count(*)=1 from storage.objects),'the recipient cannot delete the file') \g /dev/null
select folio_cancel_transfer(:'id') \g /dev/null
call act(2);select expect((select count(*)=0 from storage.objects),'revoking stops further reads') \g /dev/null
call act(1);select count(folio_begin_sealed(gen_random_uuid(),'bob',1)) from generate_series(1,9) \g /dev/null
select expect(refused($$select folio_begin_sealed(gen_random_uuid(),'bob',1)$$) like 'Your transfer space is full%','one sender is limited to ten large files') \g /dev/null
call act(2);select expect(refused($$select folio_begin_sealed(gen_random_uuid(),'alice',1)$$) is null,'one full sender does not block others') \g /dev/null
call act(3);select count(folio_begin_sealed(gen_random_uuid(),'bob',1)) from generate_series(1,10) \g /dev/null
call act(4);select folio_profile('dave') \g /dev/null
select count(refused($$select folio_begin_sealed(gen_random_uuid(),'bob',1)$$)) from generate_series(1,10) \g /dev/null
call act(2);select expect(refused($$select folio_begin_sealed(gen_random_uuid(),'alice',1)$$) like 'Shared transfer space%','total storage stays under 750 MiB') \g /dev/null
select count(folio_device_ping(gen_random_uuid(),'x')) from generate_series(1,60) \g /dev/null
select expect(jsonb_array_length(folio_account_info()->'devices')=20,'an account keeps at most 20 devices') \g /dev/null
call act(5);select expect(refused($$select folio_profile('admin')$$)='That username is taken' and not folio_handle_free('admin') and not folio_handle_free('bob') and folio_handle_free('erin'),'the check tells which usernames are free') \g /dev/null
call act(1);select folio_profile('alice2') \g /dev/null
call act(5);select expect(refused($$select folio_profile('alice')$$)='That username is taken' and not folio_handle_free('alice'),'a former username stays reserved') \g /dev/null
call act(1);select folio_profile('alice') \g /dev/null
select expect(folio_account_info()->>'handle'='alice','its owner can take it back') \g /dev/null
select folio_profile('a_'||i) from generate_series(1,9)i \g /dev/null
call act(5);select folio_profile('erin') \g /dev/null
\set d1 '11111111-1111-4111-8111-111111111111'
\set d2 '22222222-2222-4222-8222-222222222222'
select 'age1pq1'||repeat('q',1950) k,'age1pq1'||repeat('p',1950) k2,repeat('A',43) s1,repeat('B',43) s2,repeat('C',86) g \gset
select folio_device_keys(:'d1','Phone',:'k',:'s1') \g /dev/null
select folio_device_keys(:'d2','Mac',:'k2',:'s2') \g /dev/null
select expect(refused(format('select folio_device_keys(%L,%L,%L,%L)',:'d1','Phone',:'k2',:'s1')) like '%cannot change' and refused(format('select folio_device_keys(%L,%L,%L,%L)',:'d1','Phone',:'k',:'s2')) like '%cannot change','the keys of a device cannot be swapped') \g /dev/null
select expect(refused(format('select folio_device_keys(gen_random_uuid(),%L,%L,%L)','x','<script>',:'s1')) is not null and refused(format('select folio_device_keys(gen_random_uuid(),%L,%L,%L)','x',:'k','short')) is not null and refused(format('select folio_device_keys(gen_random_uuid(),%L,null,null)','x')) is not null,'other text is not accepted as a key') \g /dev/null
select folio_confirm_device(:'d2',:'d1',:'g') \g /dev/null
call act(4);select folio_person('erin') p \gset
select expect(jsonb_array_length((:'p'::jsonb)->'devices')=2 and (:'p'::jsonb)->'devices'->1->'confirmations'=jsonb_build_array(jsonb_build_object('by',:'s1','signature',:'g')) and position('Phone' in :'p')=0 and position('last_seen' in :'p')=0,'others get the public keys of a person, but no device names or times') \g /dev/null
select expect(refused(format('select folio_confirm_device(%L,%L,%L)',:'d2',:'d1',:'g')) is not null and refused(format('select folio_remove_device(%L)',:'d1')) is not null,'nobody can confirm or remove the devices of others') \g /dev/null
select expect(refused(format('select folio_person_devices(%L)','00000000-0000-0000-0000-000000000005')) like 'permission denied%' and refused('select folio_open_link(gen_random_uuid())') like 'permission denied%' and refused('select folio_reserve_space()') like 'permission denied%' and refused('select folio_trim_devices(null)') like 'permission denied%','internal functions cannot be called') \g /dev/null
call act(5);select folio_remove_device(:'d1') \g /dev/null
select expect((folio_device_keys(:'d1','Phone',:'k',:'s1')->>'removed')::boolean and jsonb_array_length(folio_account_info()->'devices')=1 and refused(format('select folio_confirm_device(%L,%L,%L)',:'d2',:'d1',:'g')) is not null,'a removed device stays removed and can confirm nothing') \g /dev/null
select count(folio_device_keys(gen_random_uuid(),'x',:'k',:'s1')) from generate_series(1,30) \g /dev/null
select expect(jsonb_array_length(folio_account_info()->'devices')=20 and (folio_device_keys(:'d1','Phone',:'k',:'s1')->>'removed')::boolean,'many new devices do not bring a removed one back') \g /dev/null
call act(4);select expect(jsonb_array_length(folio_person('erin')->'devices')<=20 and position(:'d1' in folio_person('erin')::text)=0,'nothing is encrypted for a removed device any more') \g /dev/null
-- links
reset role;delete from public.folio_transfers;delete from storage.objects;set role authenticated;call act(1);
\set l '33333333-3333-4333-8333-333333333333'
select expect(refused(format('select folio_begin_link(%L,10,72,5)',:'l')) is not null and refused(format('select folio_begin_link(%L,10,24,500)',:'l')) is not null and refused(format('select folio_begin_link(%L,99999999,24,5)',:'l')) is not null,'other times, counts and sizes are refused') \g /dev/null
select folio_begin_link(:'l',10,24,2)->>'object_path' p \gset
call act(2);select expect(refused(format($$insert into storage.objects(bucket_id,name,metadata) values('folio-transfers',%L,'{"size":10}')$$,:'p')) like '%row-level security%' and refused(format('select folio_finish_link(%L)',:'l')) is not null and refused(format('select folio_begin_link(%L,10,24,2)',:'l')) is not null,'nobody else can fill, finish or take over a link') \g /dev/null
call act(1);insert into storage.objects(bucket_id,name,metadata) values('folio-transfers',:'p','{"size":10}');
set role service_role;select expect(folio_open_link(:'l') is null,'an unfinished link does not open') \g /dev/null
set role authenticated;select folio_finish_link(:'l') \g /dev/null
call act(2);select expect((select count(*)=0 from storage.objects) and folio_links()='[]' and refused(format('select folio_cancel_link(%L)',:'l')) is not null,'others do not see a link and cannot revoke it') \g /dev/null
set role anon;select expect((select count(*)=0 from storage.objects),'a visitor cannot list packages') \g /dev/null
set role service_role;select expect(folio_open_link(:'l')=:'p' and folio_open_link(:'l')=:'p' and folio_open_link(:'l') is null,'a link opens as often as chosen, not more') \g /dev/null
set role authenticated;call act(1);select expect((folio_links()->0->>'opened')::int=2 and (folio_links()->0->>'expires_at')::timestamptz<now()+interval '11 minutes','after the last time it is cleaned up soon') \g /dev/null
select gen_random_uuid() l2 \gset
select folio_begin_link(:'l2',10,1,5)->>'object_path' p2 \gset
insert into storage.objects(bucket_id,name,metadata) values('folio-transfers',:'p2','{"size":10}');select folio_finish_link(:'l2') \g /dev/null
select folio_cancel_link(:'l2') \g /dev/null
delete from storage.objects where name=:'p2';select expect((select count(*)=0 from storage.objects where name=:'p2'),'a revoked link can be deleted by its owner') \g /dev/null
set role service_role;select expect(folio_open_link(:'l2') is null,'a revoked link does not open') \g /dev/null
reset role;update public.folio_links set expires_at=now()-interval '1 second',opened=0,status='ready';set role service_role;select expect(folio_open_link(:'l') is null,'an expired link does not open') \g /dev/null
reset role;update public.folio_links set expires_at=now()+interval '1 hour',opened=0,status='ready';update public.folio_links set status='cancelled',expires_at=now() where id=:'l';select expect(folio_open_link(:'l') is null and (select count(*)=1 from public.folio_links where id=:'l' and expires_at<=now()),'a reported file can be stopped by its number and is cleaned up next') \g /dev/null
update public.folio_links set expires_at=now()-interval '1 second',status='ready';
set role authenticated;select count(folio_begin_link(gen_random_uuid(),1,48,1)) from generate_series(1,9) \g /dev/null
select expect(refused($$select folio_begin_link(gen_random_uuid(),1,48,1)$$) like 'Your transfer space is full%' and refused($$select folio_begin_sealed(gen_random_uuid(),'bob',1)$$) like 'Your transfer space is full%','links and transfers share one space') \g /dev/null
reset role;
select expect((select count(*)=3 from public.folio_former_handles),'an account reserves at most three former names') \g /dev/null
set role anon;select set_config('request.jwt.claim.sub','',false) \g /dev/null
select expect((folio_send_feedback('idea','More colours','{"version":"1.11"}','{}')->>'ok')::boolean,'a visitor can send a report') \g /dev/null
select expect(refused($$select folio_send_feedback('idea','x','{}','{}')$$) is not null and refused($$select folio_send_feedback('idea','long enough','{}',array['data:text/html;base64,AAAA'])$$)='A screenshot could not be used' and refused('select * from folio_feedback') like 'permission denied%','empty reports, other files and reading are refused') \g /dev/null
select count(refused($$select folio_send_feedback('idea','again','{}','{}')$$)) from generate_series(1,70) \g /dev/null
select expect(refused($$select folio_send_feedback('idea','again','{}','{}')$$) like 'Too many%','reports without an account are limited') \g /dev/null
reset role;set role authenticated;call act(2);select expect((folio_send_feedback('problem','It stops')->>'ok')::boolean and (folio_sync_choice('chosen')->>'ok')::boolean and folio_account_info()->>'sync_mode'='chosen','accounts still can, and remember their choice about sync') \g /dev/null
reset role;
-- The Reports page: only an account on the list, only reports, and never who sent them.
set role authenticated;call act(1);
select expect(folio_reports_new() is null and (select bool_and(refused(q)='Not available for this account') from unnest(array['select folio_reports()','select folio_report_shots(1)','select folio_report_mark(1,''done'','''')','select folio_report_add(''idea'',''mine'')','select folio_report_delete(1)','select folio_reports_flood()']) q),'an ordinary account can do nothing with reports') \g /dev/null
select expect(refused($$insert into folio_admins values('00000000-0000-0000-0000-000000000001')$$) like 'permission denied%' and refused('select folio_reports_allowed()') like 'permission denied%','nobody can put themselves on the list') \g /dev/null
reset role;insert into public.folio_admins values('00000000-0000-0000-0000-000000000003');set role authenticated;call act(3);
select expect((select bool_and(not r ?| array['user_id','handle','email']) and bool_or((r->>'account')::boolean) and bool_or(not (r->>'account')::boolean) from jsonb_array_elements(folio_reports()) r),'the list says with or without an account, never whose') \g /dev/null
select folio_reports_new() before \gset
select folio_report_add('problem','Look at this again') \g /dev/null
select expect(folio_reports_new()=:before and (folio_reports()->0->>'own')::boolean,'own notes are kept apart from reports') \g /dev/null
select (r->>'id')::bigint r from jsonb_array_elements(folio_reports()) r where (r->>'account')::boolean and not (r->>'own')::boolean limit 1 \gset
select folio_report_mark(:r,'planned','for the next version') \g /dev/null
select expect(folio_reports_new()=:before-1 and refused(format('select folio_report_mark(%s,''later'','''')',:r))='This can not be saved' and refused('select folio_report_mark(999999,''done'','''')')='This report no longer exists','a report is marked, with a note') \g /dev/null
select folio_reports_flood() gone \gset
select expect(:gone>50 and (select bool_and((r->>'account')::boolean) and count(*)>=2 from jsonb_array_elements(folio_reports()) r),'a flood without accounts goes at once, the others stay') \g /dev/null
select folio_report_delete(:r) \g /dev/null
select expect(not exists(select 1 from jsonb_array_elements(folio_reports()) r where (r->>'id')::bigint=:r),'a report can be deleted') \g /dev/null
select expect((select bool_and(refused('select * from '||t) like 'permission denied%') from unnest(array['folio_admins','folio_feedback','folio_profiles','folio_transfers','folio_links']) t),'the account on the list still cannot read any table') \g /dev/null
reset role;update public.folio_feedback set created_at=now()-interval '13 months' where own;set role authenticated;call act(2);select folio_send_feedback('idea','Another one') \g /dev/null
reset role;select expect((select count(*)=1 from public.folio_feedback where own),'own notes stay longer than reports') \g /dev/null
