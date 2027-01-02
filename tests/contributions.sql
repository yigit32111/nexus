begin;
set local search_path=public,extensions,pg_catalog;
insert into auth.users(id) values
 ('aaaaa111-1111-4111-8111-111111111111'),('aaaaa222-2222-4222-8222-222222222222'),
 ('aaaaa333-3333-4333-8333-333333333333'),('aaaaa444-4444-4444-8444-444444444444');
do $$ declare t text; r text; f regprocedure; begin
 foreach r in array array['anon','authenticated'] loop
   foreach t in array array['nexus_contribution_grants','nexus_contributions','nexus_contribution_votes'] loop
    if has_table_privilege(r,t,'select,insert,update,delete') or not (select relrowsecurity from pg_class where oid=t::regclass)
    then raise exception 'private contribution table access %', t; end if;
   end loop;
   for f in select oid::regprocedure from pg_proc where proname like 'nexus_contribution_%' loop
     if has_function_privilege(r,f,'execute') then raise exception 'private rpc access %',f; end if;
   end loop;
 end loop;
end $$;
set local role service_role;
update nexus_cache_policies set enabled=true;
do $$ declare
 a uuid:='aaaaa111-1111-4111-8111-111111111111'; b uuid:='aaaaa222-2222-4222-8222-222222222222';
 c uuid:='aaaaa333-3333-4333-8333-333333333333'; d uuid:='aaaaa444-4444-4444-8444-444444444444';
 old_id uuid; g uuid; entry uuid; k text:=repeat('a',64);
begin
 old_id:=nexus_contribution_consent(a,null,false);
 if nexus_contribution_submit(old_id,a,'luna',k,'7*8','56','math') then raise exception 'declined'; end if;
 if nexus_contribution_consent(a,null,true) is not null then raise exception 'stale first login'; end if;
 g:=nexus_contribution_consent(a,old_id,true);
 if g is null or nexus_contribution_submit(g,b,'luna',k,'7*8','56','math') then raise exception 'account'; end if;
 if not nexus_contribution_submit(g,a,'luna',k,'7*8','56','math') then raise exception 'grant'; end if;
 perform nexus_contribution_submit(g,a,'luna',k,'7*8','wrong','math');
 if not exists(select from nexus_contributions where occurrences=2 and answer='56' and status='pending') then raise exception 'overwrite'; end if;
 if exists(select from nexus_contribution_match('luna',k)) then raise exception 'pending'; end if;
 perform nexus_contribution_submit(g,a,'other',k,'7*8','56','math');
 update nexus_contributions set status='approved',approved_at=now(),version=2 where model_id='luna' returning id into entry;
 if exists(select from nexus_contribution_match('other',k)) or exists(select from nexus_contribution_match('luna',repeat('b',64)))
 or not exists(select from nexus_contribution_match('luna',k) where answer='56') then raise exception 'scope'; end if;
 update nexus_cache_policies set enabled=false;
 if exists(select from nexus_contribution_match('luna',k)) or nexus_contribution_submit(g,a,'third',k,'7*8','56','math') then raise exception 'stop'; end if;
 update nexus_cache_policies set enabled=true;
 if nexus_contribution_vote(entry,1,b,'wrong') or not nexus_contribution_vote(entry,2,b,'wrong') or nexus_contribution_vote(entry,2,b,'wrong') then raise exception 'vote'; end if;
 perform nexus_contribution_vote(entry,2,c,'wrong');
 if not exists(select from nexus_contribution_match('luna',k)) then raise exception 'threshold'; end if;
 perform nexus_contribution_vote(entry,2,d,'stale');
 if exists(select from nexus_contribution_match('luna',k)) or not exists(select from nexus_contributions where status='quarantined' and version=3 and hits=2) then raise exception 'quarantine'; end if;
 update nexus_contributions set status='approved',approved_at=now(),expires_at=now()-interval '1 minute' where id=entry;
 if exists(select from nexus_contribution_match('luna',k)) then raise exception 'expiry'; end if;
 update nexus_contributions set expires_at=now()+interval '1 day';
 old_id:=nexus_contribution_consent(a,g,false);
 if exists(select from nexus_contributions) or exists(select from nexus_contribution_votes) then raise exception 'withdrawal'; end if;
 if nexus_contribution_consent(a,g,true) is not null then raise exception 'stale tab'; end if;
 old_id:=nexus_contribution_consent(a,old_id,true);
 if nexus_contribution_submit(g,a,'luna',k,'7*8','56','math') then raise exception 'stale response'; end if;
 perform nexus_contribution_submit(old_id,a,'luna',k,'7*8','56','math');
end $$;
reset role;
delete from auth.users where id='aaaaa111-1111-4111-8111-111111111111';
do $$ begin
 if exists(select from public.nexus_contributions) or exists(select from public.nexus_contribution_grants) then raise exception 'account removal'; end if;
end $$;
rollback;
