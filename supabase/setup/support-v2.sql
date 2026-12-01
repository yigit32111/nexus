-- Isolated tests required before production application. No customer or billing mutations.
begin;
create table public.nexus_support_tickets(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 category text not null check(category in ('account','billing','model','bug','privacy','other')),
 subject text not null check(char_length(subject) between 3 and 100),
 body text not null check(char_length(body) between 10 and 2000),
 status text not null default 'open' check(status in ('open','in_progress','resolved')),
 response text check(response is null or char_length(response) between 3 and 2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,request_id),
 check((status='resolved')=(response is not null))
);
create index nexus_support_user_time on public.nexus_support_tickets(user_id,created_at desc);
create index nexus_support_queue on public.nexus_support_tickets(status,created_at desc);
alter table public.nexus_support_tickets enable row level security;
revoke all on public.nexus_support_tickets from public,anon,authenticated;
grant select,insert,update on public.nexus_support_tickets to service_role;
create function public.nexus_support_create(p_user uuid,p_request uuid,p_category text,p_subject text,p_body text) returns uuid
language plpgsql set search_path='' as $$
declare ticket uuid;
begin
 if p_user is null or p_request is null or p_category is null or p_category not in ('account','billing','model','bug','privacy','other') or p_subject is null or char_length(btrim(p_subject)) not between 3 and 100 or p_body is null or char_length(btrim(p_body)) not between 10 and 2000 then return null; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nexus-support:'||p_user::text,0));
 select id into ticket from public.nexus_support_tickets where user_id=p_user and request_id=p_request;
 if found then return ticket; end if;
 if (select count(*) from public.nexus_support_tickets where user_id=p_user and created_at>now()-interval '24 hours')>=3 or (select count(*) from public.nexus_support_tickets where user_id=p_user and status<>'resolved')>=5 then return null; end if;
 insert into public.nexus_support_tickets(user_id,request_id,category,subject,body)
 values(p_user,p_request,p_category,btrim(p_subject),btrim(p_body)) returning id into ticket;
 return ticket;
end $$;
create function public.nexus_support_update(p_id uuid,p_status text,p_response text) returns boolean language plpgsql set search_path='' as $$
begin
 if p_id is null or p_status is null then return false; end if;
 if p_status='in_progress' and p_response is null then
  update public.nexus_support_tickets set status='in_progress',updated_at=now() where id=p_id and status='open';
 elsif p_status='resolved' and p_response is not null and char_length(btrim(p_response)) between 3 and 2000 then
  update public.nexus_support_tickets set status='resolved',response=btrim(p_response),updated_at=now() where id=p_id and status in ('open','in_progress');
 else return false; end if;
 return found;
end $$;
revoke all on function public.nexus_support_create(uuid,uuid,text,text,text),public.nexus_support_update(uuid,text,text) from public,anon,authenticated;
grant execute on function public.nexus_support_create(uuid,uuid,text,text,text),public.nexus_support_update(uuid,text,text) to service_role;
commit;
