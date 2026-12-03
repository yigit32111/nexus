-- Only columns required by the service-only, security-invoker image inventory.
grant select (user_id, messages) on public.nexus_chats to service_role;
