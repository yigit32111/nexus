-- All documents and IDs here are synthetic; roll back every test write.
begin;
insert into public.nexus_gem_docs(id,user_id,gem_id,content) values
 ('fixture-a','00000000-0000-4000-8000-000000000001','gem-a','Fixture A'),
 ('fixture-b','00000000-0000-4000-8000-000000000002','gem-a','Fixture B'),
 ('fixture-c','00000000-0000-4000-8000-000000000001','gem-b','Fixture C'),
 ('fixture-d','00000000-0000-4000-8000-000000000001','gem-a','Fixture D');
set local role service_role;
do $$
declare
 a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 token uuid:='90000000-0000-4000-8000-000000000001';
 wrong uuid:='90000000-0000-4000-8000-000000000002';
 h text:=repeat('a',64);
 other_hash text:=repeat('b',64);
 claimed text;
begin
 if has_table_privilege('anon','public.nexus_knowledge_jobs','SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('authenticated','public.nexus_knowledge_jobs','SELECT,INSERT,UPDATE,DELETE')
 or has_function_privilege('authenticated','public.nexus_knowledge_enqueue(uuid,text,text,text)','EXECUTE')
 or has_function_privilege('anon','public.nexus_knowledge_claim(uuid,text,uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.nexus_knowledge_finish(uuid,text,text,text,uuid,boolean)','EXECUTE')
 or has_column_privilege('service_role','public.nexus_gem_docs','content','SELECT')
 then raise exception 'unexpected browser or document content privilege'; end if;
 if not public.nexus_knowledge_enqueue(a,'gem-a','fixture-a',h) then raise exception 'enqueue failed'; end if;
 if not public.nexus_knowledge_enqueue(a,'gem-a','fixture-a',h) then raise exception 'idempotent enqueue failed'; end if;
 if public.nexus_knowledge_enqueue(a,'gem-a','fixture-a',other_hash) then raise exception 'source replaced'; end if;
 if public.nexus_knowledge_enqueue(a,'gem-a','fixture-b',h) or public.nexus_knowledge_enqueue(a,'gem-a','fixture-c',h)
 or public.nexus_knowledge_enqueue(a,'gem-a','fixture-d','invalid') then raise exception 'invalid scope accepted'; end if;
 if not public.nexus_knowledge_enqueue(b,'gem-a','fixture-b',h) then raise exception 'second account enqueue failed'; end if;
 select c.doc_id into claimed from public.nexus_knowledge_claim(a,'gem-a',token) c;
 if claimed is distinct from 'fixture-a' then raise exception 'wrong claim'; end if;
 if exists(select 1 from public.nexus_knowledge_claim(a,'gem-a',wrong)) then raise exception 'duplicate claim'; end if;
 if public.nexus_knowledge_finish(a,'gem-a','fixture-a',h,wrong,true)
 or public.nexus_knowledge_finish(b,'gem-a','fixture-a',h,token,true)
 or public.nexus_knowledge_finish(a,'gem-a','fixture-a',other_hash,token,true)
 then raise exception 'stale or foreign finish accepted'; end if;
 if not public.nexus_knowledge_finish(a,'gem-a','fixture-a',h,token,false) then raise exception 'block failed'; end if;
 if exists(select 1 from public.nexus_knowledge_claim(a,'gem-a',wrong)) then raise exception 'blocked job reclaimed'; end if;
 if not public.nexus_knowledge_enqueue(a,'gem-a','fixture-d',h) then raise exception 'second job failed'; end if;
 select c.doc_id into claimed from public.nexus_knowledge_claim(a,'gem-a',wrong) c;
 if claimed is distinct from 'fixture-d' then raise exception 'second claim failed'; end if;
 if not public.nexus_knowledge_finish(a,'gem-a','fixture-d',h,wrong,true) then raise exception 'finish failed'; end if;
 if public.nexus_knowledge_finish(a,'gem-a','fixture-d',h,wrong,true) then raise exception 'double finish accepted'; end if;
 if not exists(select 1 from public.nexus_knowledge_jobs where doc_id='fixture-b' and state='pending') then raise exception 'foreign job changed'; end if;
end $$;
reset role;
delete from public.nexus_gem_docs where id='fixture-a';
do $$ begin
 if exists(select 1 from public.nexus_knowledge_jobs where doc_id='fixture-a') then raise exception 'document cascade failed'; end if;
end $$;
rollback;
