begin;
set local search_path=public,extensions,pg_catalog;
do $$ begin
 if has_table_privilege('authenticated','nexus_cache_entries','select') or has_table_privilege('anon','nexus_cache_metrics','insert') or has_function_privilege('authenticated','nexus_cache_summary()','execute') then raise exception 'grant'; end if;
end $$;
update nexus_cache_policies set enabled=true;
insert into nexus_cache_entries(intent,lang,category,question,answer,source,embedding) values ('math-5plus5','tr','math','5 + 5 kaçtır?','5 + 5 = 10','https://www.britannica.com/science/arithmetic',array_fill(1,array[32])::vector);
do $$declare e uuid; n int;begin
 if exists(select from nexus_cache_head('math-5plus5','tr')) then raise exception 'draft';end if;
 update nexus_cache_entries set status='VERIFIED',verified_at=now(),verified_by=gen_random_uuid(),quality=100 returning id into e;
 if not exists(select from nexus_cache_head('math-5plus5','tr') where version=2) then raise exception 'revision';end if;
 if not exists(select from nexus_cache_nearest(array_fill(1,array[32])::vector,'tr','concept-1') where score>.99) then raise exception 'vector';end if;
 if exists(select from nexus_cache_nearest(array_fill(1,array[32])::vector,'en','concept-1')) then raise exception 'language';end if;
 perform nexus_cache_vote(e,2,'00000000-0000-4000-8000-000000000001','wrong');
 if nexus_cache_vote(e,2,'00000000-0000-4000-8000-000000000001','wrong') then raise exception 'duplicate';end if;
 perform nexus_cache_vote(e,2,'00000000-0000-4000-8000-000000000002','stale');
 perform nexus_cache_vote(e,2,'00000000-0000-4000-8000-000000000003','wrong');
 if exists(select from nexus_cache_head('math-5plus5','tr')) then raise exception 'quarantine';end if;
 update nexus_cache_entries set status='VERIFIED';
 select nexus_cache_disable_category('math',jsonb_build_object(e,4)) into n;
 if n<>1 or (select count(*) from nexus_cache_versions)<>4 then raise exception 'history';end if;
 perform nexus_cache_summary();
 perform nexus_cache_cleanup();
end$$;
rollback;
