-- Separate from owner replies and the curated catalog. Never import past chats.
set local lock_timeout = '3s';
create table public.nexus_contribution_grants (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique references auth.users(id) on delete cascade,
  enabled boolean not null,
  notice_version integer not null check (notice_version = 1),
  decided_at timestamptz not null default clock_timestamp()
);
create table public.nexus_contributions (
  id uuid primary key default gen_random_uuid(),
  grant_id uuid not null references public.nexus_contribution_grants(id) on delete cascade,
  model_id text not null check (length(model_id) between 1 and 180 and model_id <> 'auto'),
  question_key text not null check (question_key ~ '^[0-9a-f]{64}$'),
  question text not null check (length(question) between 1 and 150),
  answer text not null check (length(answer) between 1 and 1500),
  category text not null,
  status text not null default 'pending' check (status in ('pending','approved','quarantined')),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  expires_at timestamptz not null default now() + interval '30 days',
  occurrences integer not null default 1,
  hits bigint not null default 0,
  vote_token uuid not null default gen_random_uuid(),
  unique (model_id,question_key),
  check (status <> 'approved' or approved_at is not null)
);
create index nexus_contribution_owner on public.nexus_contributions(grant_id,created_at);
create index nexus_contribution_queue on public.nexus_contributions(status,occurrences desc,created_at desc,id);
create index nexus_contribution_expiry on public.nexus_contributions(expires_at);
create table public.nexus_contribution_votes (
  entry_id uuid not null references public.nexus_contributions(id) on delete cascade,
  version integer not null,
  voter uuid not null references auth.users(id) on delete cascade,
  vote text not null check (vote in ('helpful','unhelpful','irrelevant','wrong','stale')),
  primary key(entry_id,version,voter)
);
create index nexus_contribution_voter on public.nexus_contribution_votes(voter);
alter table public.nexus_contribution_grants enable row level security;
alter table public.nexus_contributions enable row level security;
alter table public.nexus_contribution_votes enable row level security;
revoke all on public.nexus_contribution_grants, public.nexus_contributions, public.nexus_contribution_votes from public, anon, authenticated, service_role;
grant select,insert,delete on public.nexus_contribution_grants to service_role;
-- PostgreSQL requires column UPDATE privilege to lock the grant during submission.
grant update (id) on public.nexus_contribution_grants to service_role;
grant select,insert,update,delete on public.nexus_contributions to service_role;
grant select,insert on public.nexus_contribution_votes to service_role;

-- Replace, never reactivate, an old permission. A stale tab cannot opt back in.
create function public.nexus_contribution_consent(p_user uuid,p_previous uuid,p_enabled boolean)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare revision uuid;
begin
  if p_previous is not null then
    delete from public.nexus_contribution_grants where account_id=p_user and id=p_previous;
    if not found then return null; end if;
  end if;
  insert into public.nexus_contribution_grants(account_id,enabled,notice_version)
    values (p_user,p_enabled,1) on conflict (account_id) do nothing returning id into revision;
  return revision;
end $$;

create function public.nexus_contribution_submit(p_grant uuid,p_user uuid,p_model text,p_key text,p_question text,p_answer text,p_category text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.nexus_contribution_grants where id=p_grant and account_id=p_user and enabled and notice_version=1 for update;
  if not found or not exists (select 1 from public.nexus_cache_policies where enabled) then return false; end if;
  delete from public.nexus_contributions where id in
    (select id from public.nexus_contributions where expires_at<=now() order by expires_at limit 50 for update skip locked);
  if (select count(*) from public.nexus_contributions where grant_id=p_grant and created_at>now()-interval '1 day') >= 30 then
    return false;
  end if;
  insert into public.nexus_contributions as c(grant_id,model_id,question_key,question,answer,category)
    values(p_grant,p_model,p_key,p_question,p_answer,p_category)
    on conflict(model_id,question_key) do update set occurrences=c.occurrences+1
      where c.status='pending' and c.expires_at>now();
  return found;
end $$;

create function public.nexus_contribution_match(p_model text,p_key text)
returns table(id uuid,model_id text,question text,answer text,version integer,approved_at timestamptz,vote_token uuid)
language sql security invoker set search_path = '' as $$
  update public.nexus_contributions c set hits=c.hits+1
    where c.model_id=p_model and c.question_key=p_key and c.status='approved' and c.expires_at>now()
      and exists(select 1 from public.nexus_cache_policies where enabled)
    returning c.id,c.model_id,c.question,c.answer,c.version,c.approved_at,c.vote_token;
$$;

create function public.nexus_contribution_vote(p_id uuid,p_version integer,p_user uuid,p_vote text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.nexus_contributions where id=p_id and version=p_version and status='approved' and expires_at>now() for update;
  if not found then return false; end if;
  insert into public.nexus_contribution_votes values (p_id,p_version,p_user,p_vote) on conflict do nothing;
  if not found then return false; end if;
  if (select count(*) from public.nexus_contribution_votes where entry_id=p_id and version=p_version and vote in ('wrong','stale')) >= 3 then
    update public.nexus_contributions set status='quarantined',version=version+1,expires_at=now()+interval '30 days' where id=p_id;
  end if;
  return true;
end $$;
revoke execute on function public.nexus_contribution_consent(uuid,uuid,boolean), public.nexus_contribution_submit(uuid,uuid,text,text,text,text,text), public.nexus_contribution_match(text,text), public.nexus_contribution_vote(uuid,integer,uuid,text) from public,anon,authenticated;
grant execute on function public.nexus_contribution_consent(uuid,uuid,boolean), public.nexus_contribution_submit(uuid,uuid,text,text,text,text,text), public.nexus_contribution_match(text,text), public.nexus_contribution_vote(uuid,integer,uuid,text) to service_role;
notify pgrst, 'reload schema';
