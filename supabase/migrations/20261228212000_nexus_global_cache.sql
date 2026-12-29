begin;
create schema if not exists extensions;
create extension if not exists vector with schema extensions;
grant usage on schema extensions to service_role;
set local search_path=public,extensions,pg_catalog;

create table nexus_cache_policies (
 id boolean primary key default true check(id), enabled boolean not null default false,
 ttl jsonb not null default '{"math":365,"science":180,"vocabulary":180,"geography":90}',
 epoch uuid not null default gen_random_uuid()
);
insert into nexus_cache_policies default values;

create table nexus_cache_entries(
 id uuid primary key default gen_random_uuid(), intent text not null,lang text not null check(lang in ('tr','en')),
 category text not null,question text not null,answer text not null,source text not null,
 aliases text[] not null default '{}',pinned boolean not null default false,
 status text not null default 'DRAFT' check(status in ('DRAFT','PENDING_REVIEW','VERIFIED','REJECTED','EXPIRED','DISABLED','QUARANTINED','DELETED')),
 verified_by uuid,verified_at timestamptz, expires_at timestamptz, quality int not null default 0 check(quality between 0 and 100),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),version integer not null default 1,
 embedding vector(32) not null, model text not null default 'concept-1',
 unique(intent,lang),check(status<>'VERIFIED' or (verified_by is not null and verified_at is not null and expires_at is not null and expires_at>verified_at and quality>=95))
);
create index nexus_cache_expiry on nexus_cache_entries(expires_at) where status='VERIFIED';
create index nexus_cache_vector on nexus_cache_entries using hnsw(embedding vector_cosine_ops) where status='VERIFIED';
create table nexus_cache_versions(entry uuid references nexus_cache_entries on delete cascade,version int,snapshot jsonb not null,created_at timestamptz default now(),primary key(entry,version));
create function nexus_cache_revision() returns trigger language plpgsql set search_path=public,pg_catalog as $$
begin
 if tg_op='UPDATE' then
 insert into nexus_cache_versions values(old.id,old.version,to_jsonb(old)-'embedding',now());
 new.version:=old.version+1;
 end if;
 new.updated_at:=clock_timestamp();
 if new.status='VERIFIED' then
 new.expires_at:=new.verified_at+make_interval(days=>least(365,greatest(1,(select (ttl->>new.category)::int from nexus_cache_policies))));
 end if;
 return new;
end$$;
create trigger cache_revision before insert or update on nexus_cache_entries for each row execute function nexus_cache_revision();

create table nexus_cache_feedback(entry uuid references nexus_cache_entries on delete cascade,version int,voter uuid references auth.users on delete cascade,
 vote text not null check(vote in ('helpful','unhelpful','wrong','stale','irrelevant')),created_at timestamptz default now(),primary key(entry,version,voter));
create index nexus_cache_voter on nexus_cache_feedback(voter);
create table nexus_cache_metrics(
 id uuid primary key,created_at timestamptz not null default now(),entry uuid references nexus_cache_entries on delete set null,
 layer text not null check(layer in ('L0','L1','L2','L3','miss','bypass')),shadow boolean not null,ms real not null,tokens int not null default 0
);
create index nexus_cache_time on nexus_cache_metrics(created_at);
create index nexus_cache_hits on nexus_cache_metrics(entry);

create function nexus_cache_nearest(q vector(32),language_code text,model_version text)
returns table(candidate jsonb,score float8) language sql stable set search_path=public,extensions,pg_catalog as $$
 select to_jsonb(e)-'embedding'-'verified_by',1-(e.embedding <=> q)
 from nexus_cache_entries e where lang=language_code and model=model_version and status='VERIFIED' and expires_at>now()
 order by embedding <=> q limit 5
$$;

create function nexus_cache_vote(e uuid,v int,u uuid,choice text) returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 perform 1 from nexus_cache_entries where id=e and version=v and status='VERIFIED' and expires_at>now() for update;
 if not found then return false; end if;
 insert into nexus_cache_feedback(entry,version,voter,vote) values(e,v,u,choice) on conflict do nothing;
 if not found then return false; end if;
 if (select count(*) from nexus_cache_feedback f join auth.users a on a.id=f.voter where f.entry=e and f.version=v and vote in ('wrong','stale') and a.email_confirmed_at is not null and a.created_at<now()-interval '7 days')>=3 then
 update nexus_cache_entries set status='QUARANTINED' where id=e;
 end if;
 return true;
end$$;

create function nexus_cache_summary() returns jsonb language sql stable set search_path=public,pg_catalog as $$
 with m as (select * from nexus_cache_metrics where created_at>=now()-interval '30 days'),
 days as (select (created_at at time zone 'UTC')::date "day",layer,shadow,count(*) n,round(avg(ms)::numeric,2) mean,
 percentile_cont(.5) within group(order by ms) p50,percentile_cont(.95) within group(order by ms) p95,sum(tokens) tokens from m group by 1,2,3),
 hits as (select entry,count(*) n,max(created_at) last_hit from m where entry is not null and not shadow group by entry order by n desc limit 100),
 votes as (select entry,version,vote,count(*) n from nexus_cache_feedback group by 1,2,3)
 select jsonb_build_object('days',(select jsonb_agg(days order by "day" desc) from days),'hits',(select jsonb_agg(hits) from hits),'votes',(select jsonb_agg(votes) from votes))
$$;
create function nexus_cache_cleanup() returns void language plpgsql set search_path=public,pg_catalog as $$
begin
 update nexus_cache_entries set status='EXPIRED' where id in (select id from nexus_cache_entries where expires_at<=now() and status='VERIFIED' limit 500 for update skip locked);
 delete from nexus_cache_metrics where id in (select id from nexus_cache_metrics where created_at<now()-interval '30 days' limit 5000);
 delete from nexus_cache_feedback where ctid in (select ctid from nexus_cache_feedback where created_at<now()-interval '90 days' limit 1000);
end$$;

do $$declare t text;begin
 foreach t in array array['nexus_cache_entries','nexus_cache_versions','nexus_cache_policies','nexus_cache_metrics','nexus_cache_feedback'] loop
 execute format('alter table %I enable row level security',t);
 execute format('revoke all on %I from public,anon,authenticated,service_role',t);
 execute format('grant select,insert,update,delete on %I to service_role',t);
 end loop;
end$$;
revoke all on function nexus_cache_revision(),nexus_cache_nearest(vector,text,text),nexus_cache_vote(uuid,int,uuid,text),nexus_cache_summary(),nexus_cache_cleanup() from public,anon,authenticated;
grant execute on function nexus_cache_nearest(vector,text,text),nexus_cache_vote(uuid,int,uuid,text),nexus_cache_summary(),nexus_cache_cleanup() to service_role;
create function nexus_cache_head(i text,l text) returns table(id uuid,version int,epoch uuid,pinned boolean,aliases text[])
language sql stable set search_path=public,pg_catalog as $$
 select e.id,e.version,p.epoch,e.pinned,e.aliases from nexus_cache_entries e cross join nexus_cache_policies p
 where p.enabled and e.verified_at+make_interval(days=>least(365,greatest(1,(p.ttl->>e.category)::int)))>clock_timestamp() and e.intent=i and e.lang=l and e.status='VERIFIED' and e.expires_at>clock_timestamp() and e.model='concept-1'
$$;
revoke all on function nexus_cache_head(text,text) from public,anon,authenticated;
grant execute on function nexus_cache_head(text,text) to service_role;

-- A changed preview can never silently affect more rows.
create function nexus_cache_disable_category(c text,expected jsonb) returns int language plpgsql set search_path=pg_catalog,public as $$
declare rows_changed int;
begin
 lock table nexus_cache_entries in share row exclusive mode;
 if (select jsonb_object_agg(id,version) from nexus_cache_entries where status='VERIFIED' and (category=c or (c is null and expires_at<=now()))) is distinct from expected then raise exception 'stale preview'; end if;
 update nexus_cache_entries set status=case when c is null then 'EXPIRED' else 'DISABLED' end where status='VERIFIED' and (category=c or (c is null and expires_at<=now()));
 get diagnostics rows_changed=row_count;
 return rows_changed;
end$$;
revoke all on function nexus_cache_disable_category(text,jsonb) from public,anon,authenticated;
grant execute on function nexus_cache_disable_category(text,jsonb) to service_role;
commit;
