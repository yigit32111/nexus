-- Isolated mock storage only, not a real object upload.
begin;
insert into storage.objects(bucket_id) values('nexus-private-videos');
set local role authenticated;
do $$
begin
 if exists(select 1 from storage.objects where bucket_id='nexus-private-videos') then raise exception 'private object exposed'; end if;
 begin
  insert into storage.objects(bucket_id) values('nexus-private-videos');
  raise exception 'private object insert allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
