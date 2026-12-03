-- Allow deletion of empty storage accounts with auth.users.
-- Keep the asset-to-account RESTRICT constraint: never cascade metadata while objects may exist.
begin;
alter table public.nexus_image_storage_accounts
 drop constraint nexus_image_storage_accounts_user_id_fkey,
 add constraint nexus_image_storage_accounts_user_id_fkey
 foreign key(user_id) references auth.users(id) on delete cascade;
commit;
