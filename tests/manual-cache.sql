begin;
set local search_path=public,extensions,pg_catalog;
do $$ begin
 if has_table_privilege('anon','nexus_cache_manual_active','select')
 or has_table_privilege('authenticated','nexus_cache_manual_active','select')
 or has_table_privilege('anon','nexus_cache_manual_shared','select')
 or has_table_privilege('authenticated','nexus_cache_manual_shared','select')
 then raise exception 'manual access'; end if;
end $$;
set local role service_role;
update nexus_cache_policies set enabled=true;
do $$ declare e uuid; begin
 insert into nexus_cache_entries(intent,lang,category,model,question,aliases,manual_keys,answer,source,embedding,status)
 values ('manual-test','tr','manual','manual-1','Şu an hangi yıldayız?',array['Hangi yıldayız?'],
 array['şu an hangi yıldayız','hangi yıldayız'],'Şu an {{yıl}} yılındayız.','',array_fill(0,array[32])::vector,'PENDING_REVIEW')
 returning id into e;
 if exists(select from nexus_cache_manual_active where id=e) then raise exception 'draft'; end if;
 update nexus_cache_entries set status='VERIFIED',verified_by=gen_random_uuid(),verified_at=now(),quality=100 where id=e;
 if not exists(select from nexus_cache_manual_active where id=e and version=2 and expires_at=now()+interval '365 days')
 then raise exception 'publish'; end if;
 if (select manual_audience from nexus_cache_policies) <> 'owner'
 or exists(select from nexus_cache_manual_shared where id=e) then raise exception 'default audience'; end if;
 begin
   update nexus_cache_policies set manual_audience='unknown';
   raise exception 'invalid audience';
 exception when check_violation then null; end;
 update nexus_cache_policies set manual_audience='all';
 if not exists(select from nexus_cache_manual_shared where id=e and version=2)
 then raise exception 'shared audience'; end if;
 update nexus_cache_policies set manual_audience='owner';
 if exists(select from nexus_cache_manual_shared where id=e)
 or not exists(select from nexus_cache_manual_active where id=e)
 then raise exception 'revoke sharing'; end if;
 update nexus_cache_policies set manual_audience='all';
 if exists(select from nexus_cache_nearest(array_fill(1,array[32])::vector,'tr','concept-1') where candidate->>'id'=e::text)
 then raise exception 'vector'; end if;
 begin
   insert into nexus_cache_entries(intent,lang,category,model,question,manual_keys,answer,source,embedding)
   values ('manual-other','tr','manual','manual-1','Hangi yıldayız?',array['hangi yıldayız'],'Other','',array_fill(0,array[32])::vector);
   raise exception 'collision';
 exception when unique_violation then null; end;
 update nexus_cache_policies set enabled=false;
 if exists(select from nexus_cache_manual_active where id=e)
 or exists(select from nexus_cache_manual_shared where id=e) then raise exception 'policy'; end if;
 update nexus_cache_policies set enabled=true;
 update nexus_cache_entries set status='DISABLED' where id=e;
 if exists(select from nexus_cache_manual_active where id=e) then raise exception 'disabled'; end if;
 update nexus_cache_entries set status='VERIFIED',verified_at=now()-interval '366 days' where id=e;
 if exists(select from nexus_cache_manual_active where id=e) then raise exception 'expired'; end if;
 if (select count(*) from nexus_cache_versions where entry=e)<>3 then raise exception 'history'; end if;
end $$;
rollback;
