-- Run on an empty isolated migrated fixture only.
begin;
set local search_path=public,extensions,pg_catalog;
insert into nexus_cache_entries(intent,lang,category,question,answer,source,embedding,status,verified_by,verified_at,quality)
select 'fixture-'||n,'tr','math','test','test','fixture',array(select (sin(n*i)+1)::real from generate_series(1,32) i)::vector,'VERIFIED',gen_random_uuid(),now(),100 from generate_series(1,1000) n;
analyze nexus_cache_entries;
create temp table times (ms double precision);
do $$declare t timestamptz;vec vector(32);
begin
 for j in 1..500 loop
 select embedding into vec from nexus_cache_entries where intent='fixture-'||j;
 t:=clock_timestamp();
 perform * from nexus_cache_nearest(vec,'tr','concept-1');
 insert into times values(1000*extract(epoch from clock_timestamp()-t));
 end loop;
end$$;
select percentile_cont(array[.5,.95,.99]) within group(order by ms) from times;
rollback;
