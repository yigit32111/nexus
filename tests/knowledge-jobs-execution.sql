-- Disposable fixtures: never use production document or preference data.
begin;
insert into public.nexus_user_settings(user_id,prefs) values
 ('00000000-0000-4000-8000-000000000001','{"semanticEmbeddings":true}'),
 ('00000000-0000-4000-8000-000000000002','{"semanticEmbeddings":"true"}')
 on conflict(user_id) do update set prefs=excluded.prefs;
insert into public.nexus_gem_docs(id,user_id,gem_id,content) values
 ('execution-a','00000000-0000-4000-8000-000000000001','gem-a','Synthetic A'),
 ('execution-b','00000000-0000-4000-8000-000000000002','gem-a','Synthetic B');
set local role service_role;
do $$
declare
 a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 token uuid:='90000000-0000-4000-8000-000000000001';
 wrong uuid:='90000000-0000-4000-8000-000000000002';
 h text;
 rows jsonb:=jsonb_build_array(jsonb_build_object('passage_index',0,'content_hash',repeat('a',64),'embedding','[0.1]'));
begin
 if has_column_privilege('service_role','public.nexus_gem_docs','content','SELECT')
 or has_column_privilege('service_role','public.nexus_user_settings','prefs','SELECT')
 or has_function_privilege('authenticated','public.nexus_knowledge_prepare_scope(uuid,text)','EXECUTE')
 or has_function_privilege('anon','public.nexus_knowledge_write_batch(uuid,text,text,text,uuid,jsonb)','EXECUTE')
 then raise exception 'unexpected private access'; end if;
 if public.nexus_knowledge_prepare_scope(b,'gem-a')<>0 then raise exception 'string consent accepted'; end if;
 if public.nexus_knowledge_prepare_scope(a,'gem-a')<>1 or public.nexus_knowledge_prepare_scope(a,'gem-b')<>0 then raise exception 'scope queue failed'; end if;
 select source_hash into h from public.nexus_knowledge_claim(a,'gem-a',token);
 if h is null or h<>encode(extensions.digest('v4:nemotron-3.5-embed-1b:1024:search-query-document:sentence-v1'||E'\n'||'Synthetic A','sha256'),'hex') then raise exception 'wrong source version'; end if;
 if not public.nexus_knowledge_active(a,'gem-a','execution-a',h,token) or public.nexus_knowledge_active(b,'gem-a','execution-a',h,token) then raise exception 'wrong active scope'; end if;
 if public.nexus_knowledge_write_batch(a,'gem-a','execution-a',h,wrong,rows)
 or public.nexus_knowledge_write_batch(b,'gem-a','execution-a',h,token,rows)
 or public.nexus_knowledge_write_batch(a,'gem-a','execution-a',h,token,'{}')
 or public.nexus_knowledge_write_batch(a,'gem-a','execution-a',h,token,rows||rows) then raise exception 'invalid write accepted'; end if;
 if not public.nexus_knowledge_write_batch(a,'gem-a','execution-a',h,token,rows) then raise exception 'valid batch denied'; end if;
 if (select count(*) from public.nexus_gem_passage_vectors_v4 where user_id=a and gem_id='gem-a' and doc_id='execution-a')<>1 then raise exception 'verified row missing'; end if;
end $$;
reset role;
update public.nexus_user_settings set prefs='{"semanticEmbeddings":false}' where user_id='00000000-0000-4000-8000-000000000001';
set local role service_role;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001'; token uuid:='90000000-0000-4000-8000-000000000001'; h text;
begin
 select source_hash into h from public.nexus_knowledge_jobs where doc_id='execution-a';
 if public.nexus_knowledge_active(a,'gem-a','execution-a',h,token)
 or public.nexus_knowledge_write_batch(a,'gem-a','execution-a',h,token,jsonb_build_array(jsonb_build_object('passage_index',1,'content_hash',repeat('b',64),'embedding','[0.1]')))
 or public.nexus_knowledge_finish(a,'gem-a','execution-a',h,token,true) then raise exception 'revoked consent accepted'; end if;
 if not exists(select 1 from public.nexus_knowledge_jobs where doc_id='execution-a' and state='blocked') then raise exception 'blocked state missing'; end if;
end $$;
reset role;
update public.nexus_user_settings set prefs='{"semanticEmbeddings":true}' where user_id='00000000-0000-4000-8000-000000000001';
set local role service_role;
do $$
begin
 if public.nexus_knowledge_prepare_scope('00000000-0000-4000-8000-000000000001','gem-a')<>0 then raise exception 'same-version blocked retry'; end if;
end $$;
reset role;
update public.nexus_gem_docs set content='Synthetic A changed' where id='execution-a';
set local role service_role;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001'; token uuid:='90000000-0000-4000-8000-000000000002'; h text;
begin
 if public.nexus_knowledge_prepare_scope(a,'gem-a')<>1 then raise exception 'new version not prepared'; end if;
 select source_hash into h from public.nexus_knowledge_claim(a,'gem-a',token);
 if h is null then raise exception 'new version not claimed'; end if;
 if public.nexus_knowledge_write_batch(a,'gem-a','execution-a',repeat('a',64),token,jsonb_build_array(jsonb_build_object('passage_index',1,'content_hash',repeat('b',64),'embedding','[0.1]'))) then raise exception 'stale version accepted'; end if;
end $$;
reset role;
update public.nexus_gem_docs set content='Synthetic A changed again' where id='execution-a';
set local role service_role;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001'; token uuid:='90000000-0000-4000-8000-000000000002'; h text;
begin
 select source_hash into h from public.nexus_knowledge_jobs where doc_id='execution-a';
 if public.nexus_knowledge_active(a,'gem-a','execution-a',h,token)
 or public.nexus_knowledge_write_batch(a,'gem-a','execution-a',h,token,jsonb_build_array(jsonb_build_object('passage_index',1,'content_hash',repeat('b',64),'embedding','[0.1]')))
 or public.nexus_knowledge_finish(a,'gem-a','execution-a',h,token,true) then raise exception 'changed source accepted'; end if;
end $$;
reset role;
delete from public.nexus_gem_docs where id='execution-a';
do $$ begin
 if exists(select 1 from public.nexus_knowledge_jobs where doc_id='execution-a') or exists(select 1 from public.nexus_gem_passage_vectors_v4 where doc_id='execution-a') then raise exception 'cascade failure'; end if;
end $$;
rollback;
