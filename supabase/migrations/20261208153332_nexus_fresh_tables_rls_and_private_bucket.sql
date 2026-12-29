set local search_path = pg_catalog, public, extensions;
set local check_function_bodies = off;
create table public."nexus_admin_model_access" ("user_id" uuid not null);
alter table public."nexus_admin_model_access" enable row level security;
revoke all on table public."nexus_admin_model_access" from public, anon, authenticated, service_role;
create table public."nexus_benchmark_grant_v1" ("owner_id" uuid not null,
"created_at" timestamp with time zone default now() not null,
"expires_at" timestamp with time zone not null,
"revoked_at" timestamp with time zone,
"blocked" boolean default false not null);
alter table public."nexus_benchmark_grant_v1" enable row level security;
revoke all on table public."nexus_benchmark_grant_v1" from public, anon, authenticated, service_role;
create table public."nexus_benchmark_hold_v1" ("request_id" uuid not null,
"owner_id" uuid not null,
"case_id" text not null,
"reserved_microusd" bigint not null,
"actual_microusd" bigint,
"created_at" timestamp with time zone default now() not null);
alter table public."nexus_benchmark_hold_v1" enable row level security;
revoke all on table public."nexus_benchmark_hold_v1" from public, anon, authenticated, service_role;
create table public."nexus_billing_checkouts" ("user_id" uuid not null,
"token" uuid not null,
"expires_at" timestamp with time zone not null);
alter table public."nexus_billing_checkouts" enable row level security;
revoke all on table public."nexus_billing_checkouts" from public, anon, authenticated, service_role;
create table public."nexus_billing_environment" ("id" boolean default true not null,
"mode" text not null);
alter table public."nexus_billing_environment" enable row level security;
revoke all on table public."nexus_billing_environment" from public, anon, authenticated, service_role;
create table public."nexus_billing_grants" ("source" text not null,
"user_id" uuid not null,
"subscription" text,
"starts_at" timestamp with time zone not null,
"ends_at" timestamp with time zone,
"amount" bigint not null,
"spent" bigint default 0 not null,
"held" bigint default 0 not null,
"refunded" boolean default false not null);
alter table public."nexus_billing_grants" enable row level security;
revoke all on table public."nexus_billing_grants" from public, anon, authenticated, service_role;
create table public."nexus_billing_holds" ("id" uuid not null,
"user_id" uuid not null,
"model" text not null,
"created_at" timestamp with time zone default now() not null,
"amount" bigint not null,
"actual" bigint);
alter table public."nexus_billing_holds" enable row level security;
revoke all on table public."nexus_billing_holds" from public, anon, authenticated, service_role;
create table public."nexus_billing_parts" ("request_id" uuid not null,
"source" text not null,
"amount" bigint not null);
alter table public."nexus_billing_parts" enable row level security;
revoke all on table public."nexus_billing_parts" from public, anon, authenticated, service_role;
create table public."nexus_billing_subscriptions" ("id" text not null,
"user_id" uuid not null,
"status" text not null,
"offer" text not null,
"updated_at" timestamp with time zone not null,
"ends_at" timestamp with time zone);
alter table public."nexus_billing_subscriptions" enable row level security;
revoke all on table public."nexus_billing_subscriptions" from public, anon, authenticated, service_role;
create table public."nexus_canvas_snapshots" ("user_id" uuid not null,
"revision" bigint not null,
"doc" jsonb,
"updated_at" timestamp with time zone default now() not null);
alter table public."nexus_canvas_snapshots" enable row level security;
revoke all on table public."nexus_canvas_snapshots" from public, anon, authenticated, service_role;
create table public."nexus_chats" ("id" text not null,
"user_id" uuid not null,
"title" text default 'Yeni sohbet'::text not null,
"messages" jsonb default '[]'::jsonb not null,
"created_at" timestamp with time zone default now() not null,
"updated_at" timestamp with time zone default now() not null,
"pinned" boolean default false not null,
"archived" boolean default false not null,
"project_id" uuid);
alter table public."nexus_chats" enable row level security;
revoke all on table public."nexus_chats" from public, anon, authenticated, service_role;
create table public."nexus_core_admin_audit" ("id" uuid default gen_random_uuid() not null,
"actor_id" uuid not null,
"action" text not null,
"details" jsonb not null,
"created_at" timestamp with time zone default now() not null);
alter table public."nexus_core_admin_audit" enable row level security;
revoke all on table public."nexus_core_admin_audit" from public, anon, authenticated, service_role;
create table public."nexus_core_chat_holds" ("id" uuid not null,
"user_id" uuid not null,
"day" date not null,
"amount" bigint not null,
"actual" bigint);
alter table public."nexus_core_chat_holds" enable row level security;
revoke all on table public."nexus_core_chat_holds" from public, anon, authenticated, service_role;
create table public."nexus_core_daily" ("day" date not null,
"user_id" uuid not null,
"requests" integer default 0 not null,
"images" integer default 0 not null,
"reserved_microusd" bigint default 0 not null);
alter table public."nexus_core_daily" enable row level security;
revoke all on table public."nexus_core_daily" from public, anon, authenticated, service_role;
create table public."nexus_core_limits" ("id" boolean default true not null,
"user_requests" integer default 50 not null,
"global_requests" integer default 500 not null,
"user_images" integer default 5 not null,
"global_images" integer default 30 not null,
"user_budget_microusd" bigint default 250000 not null,
"global_budget_microusd" bigint default 2000000 not null,
"paid_enabled" boolean default false not null);
alter table public."nexus_core_limits" enable row level security;
revoke all on table public."nexus_core_limits" from public, anon, authenticated, service_role;
create table public."nexus_credit_reservations" ("request_id" uuid not null,
"user_id" uuid not null,
"period_start" date not null,
"amount_microusd" bigint not null,
"actual_microusd" bigint,
"created_at" timestamp with time zone default now() not null,
"settled_at" timestamp with time zone);
alter table public."nexus_credit_reservations" enable row level security;
revoke all on table public."nexus_credit_reservations" from public, anon, authenticated, service_role;
create table public."nexus_credit_wallets" ("user_id" uuid not null,
"period_start" date not null,
"budget_microusd" bigint default 5000000 not null,
"spent_microusd" bigint default 0 not null,
"reserved_microusd" bigint default 0 not null,
"blocked" boolean default false not null);
alter table public."nexus_credit_wallets" enable row level security;
revoke all on table public."nexus_credit_wallets" from public, anon, authenticated, service_role;
create table public."nexus_developer_access_v1" ("owner_id" uuid not null,
"enabled_until" timestamp with time zone default '-infinity'::timestamp with time zone not null,
"last_run_at" timestamp with time zone,
"lease_id" uuid,
"lease_until" timestamp with time zone,
"last_status" text,
"last_completed_at" timestamp with time zone);
alter table public."nexus_developer_access_v1" enable row level security;
revoke all on table public."nexus_developer_access_v1" from public, anon, authenticated, service_role;
create table public."nexus_gem_docs" ("id" text not null,
"user_id" uuid not null,
"gem_id" text not null,
"file_name" text not null,
"chunk_index" integer default 0 not null,
"content" text not null,
"created_at" timestamp with time zone default now() not null,
"knowledge_source_hash" text generated always as (encode(extensions.digest((('v4:nemotron-3.5-embed-1b:1024:search-query-document:sentence-v1'::text || '
'::text) || content), 'sha256'::text), 'hex'::text)) stored);
alter table public."nexus_gem_docs" enable row level security;
revoke all on table public."nexus_gem_docs" from public, anon, authenticated, service_role;
create table public."nexus_gem_passage_vectors_v4" ("doc_id" text not null,
"user_id" uuid not null,
"gem_id" text not null,
"passage_index" integer not null,
"content_hash" text not null,
"model_id" text not null,
"embedding" extensions.vector(1024) not null,
"updated_at" timestamp with time zone default now() not null);
alter table public."nexus_gem_passage_vectors_v4" enable row level security;
revoke all on table public."nexus_gem_passage_vectors_v4" from public, anon, authenticated, service_role;
create table public."nexus_gem_vectors_v3" ("doc_id" text not null,
"user_id" uuid not null,
"gem_id" text not null,
"content_hash" text not null,
"model_id" text not null,
"embedding" extensions.vector(1024) not null,
"updated_at" timestamp with time zone default now() not null);
alter table public."nexus_gem_vectors_v3" enable row level security;
revoke all on table public."nexus_gem_vectors_v3" from public, anon, authenticated, service_role;
create table public."nexus_gift_pro" ("id" uuid default gen_random_uuid() not null,
"user_id" uuid not null,
"granted_by" uuid not null,
"created_at" timestamp with time zone default now() not null,
"expires_at" timestamp with time zone not null,
"allowance" bigint not null,
"revoked_at" timestamp with time zone,
"revoked_by" uuid);
alter table public."nexus_gift_pro" enable row level security;
revoke all on table public."nexus_gift_pro" from public, anon, authenticated, service_role;
create table public."nexus_gift_pro_holds" ("request_id" uuid not null,
"gift_id" uuid not null,
"amount" bigint not null,
"actual" bigint);
alter table public."nexus_gift_pro_holds" enable row level security;
revoke all on table public."nexus_gift_pro_holds" from public, anon, authenticated, service_role;
create table public."nexus_image_storage_accounts" ("user_id" uuid not null);
alter table public."nexus_image_storage_accounts" enable row level security;
revoke all on table public."nexus_image_storage_accounts" from public, anon, authenticated, service_role;
create table public."nexus_image_storage_assets" ("id" uuid not null,
"user_id" uuid not null,
"state" text not null,
"bytes" bigint not null,
"created_at" timestamp with time zone default now() not null,
"stored_at" timestamp with time zone);
alter table public."nexus_image_storage_assets" enable row level security;
revoke all on table public."nexus_image_storage_assets" from public, anon, authenticated, service_role;
create table public."nexus_knowledge_jobs" ("doc_id" text not null,
"user_id" uuid not null,
"gem_id" text not null,
"source_hash" text not null,
"state" text default 'pending'::text not null,
"claim_token" uuid,
"created_at" timestamp with time zone default now() not null,
"updated_at" timestamp with time zone default now() not null);
alter table public."nexus_knowledge_jobs" enable row level security;
revoke all on table public."nexus_knowledge_jobs" from public, anon, authenticated, service_role;
create table public."nexus_memory_snapshots" ("user_id" uuid not null,
"revision" bigint not null,
"records" jsonb not null,
"updated_at" timestamp with time zone default now() not null);
alter table public."nexus_memory_snapshots" enable row level security;
revoke all on table public."nexus_memory_snapshots" from public, anon, authenticated, service_role;
create table public."nexus_model_health" ("model_id" text not null,
"samples" bigint default 0 not null,
"successes" bigint default 0 not null,
"latency_ms" double precision not null,
"failure_rate" double precision not null,
"updated_at" timestamp with time zone default now() not null);
alter table public."nexus_model_health" enable row level security;
revoke all on table public."nexus_model_health" from public, anon, authenticated, service_role;
create table public."nexus_presence" ("user_id" uuid not null,
"seen_at" timestamp with time zone default now() not null);
alter table public."nexus_presence" enable row level security;
revoke all on table public."nexus_presence" from public, anon, authenticated, service_role;
create table public."nexus_projects" ("id" uuid default gen_random_uuid() not null,
"user_id" uuid not null,
"name" text not null,
"instructions" text default ''::text not null,
"notes" text default ''::text not null,
"created_at" timestamp with time zone default now() not null);
alter table public."nexus_projects" enable row level security;
revoke all on table public."nexus_projects" from public, anon, authenticated, service_role;
create table public."nexus_provider_generation_links" ("operation_id" uuid not null,
"provider_generation_id" text not null,
"created_at" timestamp with time zone default now() not null);
alter table public."nexus_provider_generation_links" enable row level security;
revoke all on table public."nexus_provider_generation_links" from public, anon, authenticated, service_role;
create table public."nexus_shares" ("id" text not null,
"user_id" uuid not null,
"title" text not null,
"share_type" text default 'canvas'::text not null,
"language" text default 'markdown'::text not null,
"content" text default ''::text not null,
"messages" jsonb default '[]'::jsonb not null,
"created_at" timestamp with time zone default now() not null);
alter table public."nexus_shares" enable row level security;
revoke all on table public."nexus_shares" from public, anon, authenticated, service_role;
create table public."nexus_support_tickets" ("id" uuid default gen_random_uuid() not null,
"user_id" uuid not null,
"request_id" uuid not null,
"category" text not null,
"subject" text not null,
"body" text not null,
"status" text default 'open'::text not null,
"response" text,
"created_at" timestamp with time zone default now() not null,
"updated_at" timestamp with time zone default now() not null);
alter table public."nexus_support_tickets" enable row level security;
revoke all on table public."nexus_support_tickets" from public, anon, authenticated, service_role;
create table public."nexus_usage_logs" ("id" uuid default gen_random_uuid() not null,
"user_id" uuid not null,
"model" text not null,
"provider" text not null,
"feature" text default 'chat'::text not null,
"prompt_tokens" integer default 0 not null,
"completion_tokens" integer default 0 not null,
"created_at" timestamp with time zone default now() not null,
"cost_microusd" bigint);
alter table public."nexus_usage_logs" enable row level security;
revoke all on table public."nexus_usage_logs" from public, anon, authenticated, service_role;
create table public."nexus_user_settings" ("user_id" uuid not null,
"prefs" jsonb default '{}'::jsonb not null,
"updated_at" timestamp with time zone default now() not null,
"knowledge_semantic_allowed" boolean generated always as (COALESCE(((prefs -> 'semanticEmbeddings'::text) = 'true'::jsonb), false)) stored);
alter table public."nexus_user_settings" enable row level security;
revoke all on table public."nexus_user_settings" from public, anon, authenticated, service_role;
alter table public."nexus_admin_model_access" add constraint "nexus_admin_model_access_pkey" PRIMARY KEY (user_id);
alter table public."nexus_benchmark_grant_v1" add constraint "nexus_benchmark_grant_v1_check" CHECK (expires_at > created_at AND expires_at <= (created_at + '00:15:00'::interval));
alter table public."nexus_benchmark_grant_v1" add constraint "nexus_benchmark_grant_v1_pkey" PRIMARY KEY (owner_id);
alter table public."nexus_benchmark_hold_v1" add constraint "nexus_benchmark_hold_v1_actual_microusd_check" CHECK (actual_microusd >= 0 AND actual_microusd <= '1000000000000'::bigint);
alter table public."nexus_benchmark_hold_v1" add constraint "nexus_benchmark_hold_v1_case_id_check" CHECK (case_id ~ '^(chat|math|logic|code|context|instruction)-[1-4]$'::text);
alter table public."nexus_benchmark_hold_v1" add constraint "nexus_benchmark_hold_v1_owner_id_case_id_key" UNIQUE (owner_id, case_id);
alter table public."nexus_benchmark_hold_v1" add constraint "nexus_benchmark_hold_v1_pkey" PRIMARY KEY (request_id);
alter table public."nexus_benchmark_hold_v1" add constraint "nexus_benchmark_hold_v1_reserved_microusd_check" CHECK (reserved_microusd >= 1 AND reserved_microusd <= 300000);
alter table public."nexus_billing_checkouts" add constraint "nexus_billing_checkouts_pkey" PRIMARY KEY (user_id);
alter table public."nexus_billing_environment" add constraint "nexus_billing_environment_id_check" CHECK (id);
alter table public."nexus_billing_environment" add constraint "nexus_billing_environment_mode_check" CHECK (mode = ANY (ARRAY['test'::text, 'live'::text]));
alter table public."nexus_billing_environment" add constraint "nexus_billing_environment_pkey" PRIMARY KEY (id);
alter table public."nexus_billing_grants" add constraint "nexus_billing_grants_amount_check" CHECK (amount >= 0);
alter table public."nexus_billing_grants" add constraint "nexus_billing_grants_pkey" PRIMARY KEY (source);
alter table public."nexus_billing_holds" add constraint "nexus_billing_holds_actual_check" CHECK (actual >= 0);
alter table public."nexus_billing_holds" add constraint "nexus_billing_holds_amount_check" CHECK (amount > 0);
alter table public."nexus_billing_holds" add constraint "nexus_billing_holds_pkey" PRIMARY KEY (id);
alter table public."nexus_billing_parts" add constraint "nexus_billing_parts_amount_check" CHECK (amount > 0);
alter table public."nexus_billing_parts" add constraint "nexus_billing_parts_pkey" PRIMARY KEY (request_id, source);
alter table public."nexus_billing_subscriptions" add constraint "nexus_billing_subscriptions_pkey" PRIMARY KEY (id);
alter table public."nexus_canvas_snapshots" add constraint "nexus_canvas_snapshots_doc_check" CHECK (doc IS NULL OR jsonb_typeof(doc) = 'object'::text AND octet_length(doc::text) <= 2200000);
alter table public."nexus_canvas_snapshots" add constraint "nexus_canvas_snapshots_pkey" PRIMARY KEY (user_id);
alter table public."nexus_canvas_snapshots" add constraint "nexus_canvas_snapshots_revision_check" CHECK (revision >= 1 AND revision <= '9007199254740991'::bigint);
alter table public."nexus_chats" add constraint "nexus_chats_pkey" PRIMARY KEY (id);
alter table public."nexus_core_admin_audit" add constraint "nexus_core_admin_audit_pkey" PRIMARY KEY (id);
alter table public."nexus_core_chat_holds" add constraint "nexus_core_chat_holds_actual_check" CHECK (actual >= 0);
alter table public."nexus_core_chat_holds" add constraint "nexus_core_chat_holds_amount_check" CHECK (amount >= 1 AND amount <= 100000000);
alter table public."nexus_core_chat_holds" add constraint "nexus_core_chat_holds_pkey" PRIMARY KEY (id);
alter table public."nexus_core_daily" add constraint "nexus_core_daily_check" CHECK (requests >= 0 AND images >= 0 AND reserved_microusd >= 0);
alter table public."nexus_core_daily" add constraint "nexus_core_daily_pkey" PRIMARY KEY (day, user_id);
alter table public."nexus_core_limits" add constraint "nexus_core_limits_global_budget_microusd_check" CHECK (global_budget_microusd >= 0 AND global_budget_microusd <= 1000000000);
alter table public."nexus_core_limits" add constraint "nexus_core_limits_global_images_check" CHECK (global_images >= 0 AND global_images <= 10000);
alter table public."nexus_core_limits" add constraint "nexus_core_limits_global_requests_check" CHECK (global_requests >= 1 AND global_requests <= 100000);
alter table public."nexus_core_limits" add constraint "nexus_core_limits_id_check" CHECK (id);
alter table public."nexus_core_limits" add constraint "nexus_core_limits_pkey" PRIMARY KEY (id);
alter table public."nexus_core_limits" add constraint "nexus_core_limits_user_budget_microusd_check" CHECK (user_budget_microusd >= 0 AND user_budget_microusd <= 100000000);
alter table public."nexus_core_limits" add constraint "nexus_core_limits_user_images_check" CHECK (user_images >= 0 AND user_images <= 1000);
alter table public."nexus_core_limits" add constraint "nexus_core_limits_user_requests_check" CHECK (user_requests >= 1 AND user_requests <= 10000);
alter table public."nexus_credit_reservations" add constraint "nexus_credit_reservations_actual_microusd_check" CHECK (actual_microusd >= 0 AND actual_microusd <= 100000000);
alter table public."nexus_credit_reservations" add constraint "nexus_credit_reservations_amount_microusd_check" CHECK (amount_microusd >= 1 AND amount_microusd <= 5000000);
alter table public."nexus_credit_reservations" add constraint "nexus_credit_reservations_check" CHECK ((actual_microusd IS NULL) = (settled_at IS NULL));
alter table public."nexus_credit_reservations" add constraint "nexus_credit_reservations_pkey" PRIMARY KEY (request_id);
alter table public."nexus_credit_wallets" add constraint "nexus_credit_wallets_budget_microusd_check" CHECK (budget_microusd >= 0 AND budget_microusd <= 5000000);
alter table public."nexus_credit_wallets" add constraint "nexus_credit_wallets_period_start_check" CHECK (EXTRACT(day FROM period_start) = 1::numeric);
alter table public."nexus_credit_wallets" add constraint "nexus_credit_wallets_pkey" PRIMARY KEY (user_id, period_start);
alter table public."nexus_credit_wallets" add constraint "nexus_credit_wallets_reserved_microusd_check" CHECK (reserved_microusd >= 0);
alter table public."nexus_credit_wallets" add constraint "nexus_credit_wallets_spent_microusd_check" CHECK (spent_microusd >= 0);
alter table public."nexus_developer_access_v1" add constraint "nexus_developer_access_v1_last_status_check" CHECK (last_status = ANY (ARRAY['running'::text, 'passed'::text, 'failed'::text, 'revoked'::text]));
alter table public."nexus_developer_access_v1" add constraint "nexus_developer_access_v1_pkey" PRIMARY KEY (owner_id);
alter table public."nexus_gem_docs" add constraint "nexus_gem_docs_pkey" PRIMARY KEY (id);
alter table public."nexus_gem_passage_vectors_v4" add constraint "nexus_gem_passage_vectors_v4_content_hash_check" CHECK (content_hash ~ '^[a-f0-9]{64}$'::text);
alter table public."nexus_gem_passage_vectors_v4" add constraint "nexus_gem_passage_vectors_v4_model_id_check" CHECK (model_id = 'nvidia/nemotron-3.5-embed-1b:free'::text);
alter table public."nexus_gem_passage_vectors_v4" add constraint "nexus_gem_passage_vectors_v4_passage_index_check" CHECK (passage_index >= 0 AND passage_index <= 119);
alter table public."nexus_gem_passage_vectors_v4" add constraint "nexus_gem_passage_vectors_v4_pkey" PRIMARY KEY (doc_id, passage_index, model_id);
alter table public."nexus_gem_vectors_v3" add constraint "nexus_gem_vectors_v3_content_hash_check" CHECK (content_hash ~ '^[a-f0-9]{64}$'::text);
alter table public."nexus_gem_vectors_v3" add constraint "nexus_gem_vectors_v3_model_id_check" CHECK (model_id = 'nvidia/nemotron-3.5-embed-1b:free'::text);
alter table public."nexus_gem_vectors_v3" add constraint "nexus_gem_vectors_v3_pkey" PRIMARY KEY (doc_id, model_id);
alter table public."nexus_gift_pro" add constraint "nexus_gift_pro_allowance_check" CHECK (allowance = ANY (ARRAY[500000::bigint, 1000000::bigint, 2000000::bigint]));
alter table public."nexus_gift_pro" add constraint "nexus_gift_pro_check" CHECK (user_id <> granted_by);
alter table public."nexus_gift_pro" add constraint "nexus_gift_pro_check1" CHECK (expires_at > created_at);
alter table public."nexus_gift_pro" add constraint "nexus_gift_pro_pkey" PRIMARY KEY (id);
alter table public."nexus_gift_pro_holds" add constraint "nexus_gift_pro_holds_actual_check" CHECK (actual >= 0);
alter table public."nexus_gift_pro_holds" add constraint "nexus_gift_pro_holds_amount_check" CHECK (amount > 0);
alter table public."nexus_gift_pro_holds" add constraint "nexus_gift_pro_holds_pkey" PRIMARY KEY (request_id);
alter table public."nexus_image_storage_accounts" add constraint "nexus_image_storage_accounts_pkey" PRIMARY KEY (user_id);
alter table public."nexus_image_storage_assets" add constraint "nexus_image_storage_assets_bytes_check" CHECK (bytes >= 1 AND bytes <= 7340032);
alter table public."nexus_image_storage_assets" add constraint "nexus_image_storage_assets_check" CHECK (state = 'reserved'::text AND stored_at IS NULL OR state <> 'reserved'::text AND stored_at IS NOT NULL);
alter table public."nexus_image_storage_assets" add constraint "nexus_image_storage_assets_pkey" PRIMARY KEY (id);
alter table public."nexus_image_storage_assets" add constraint "nexus_image_storage_assets_state_check" CHECK (state = ANY (ARRAY['reserved'::text, 'stored'::text, 'orphaned'::text, 'deleting'::text]));
alter table public."nexus_knowledge_jobs" add constraint "nexus_knowledge_jobs_check" CHECK ((state = 'claimed'::text) = (claim_token IS NOT NULL));
alter table public."nexus_knowledge_jobs" add constraint "nexus_knowledge_jobs_gem_id_check" CHECK (char_length(gem_id) >= 1 AND char_length(gem_id) <= 100);
alter table public."nexus_knowledge_jobs" add constraint "nexus_knowledge_jobs_pkey" PRIMARY KEY (doc_id);
alter table public."nexus_knowledge_jobs" add constraint "nexus_knowledge_jobs_source_hash_check" CHECK (source_hash ~ '^[a-f0-9]{64}$'::text);
alter table public."nexus_knowledge_jobs" add constraint "nexus_knowledge_jobs_state_check" CHECK (state = ANY (ARRAY['pending'::text, 'claimed'::text, 'completed'::text, 'blocked'::text]));
alter table public."nexus_memory_snapshots" add constraint "nexus_memory_snapshots_pkey" PRIMARY KEY (user_id);
alter table public."nexus_memory_snapshots" add constraint "nexus_memory_snapshots_records_check" CHECK (jsonb_typeof(records) = 'array'::text AND octet_length(records::text) <= 131072);
alter table public."nexus_memory_snapshots" add constraint "nexus_memory_snapshots_revision_check" CHECK (revision >= 1 AND revision <= '9007199254740991'::bigint);
alter table public."nexus_model_health" add constraint "nexus_model_health_check" CHECK (successes >= 0 AND successes <= samples);
alter table public."nexus_model_health" add constraint "nexus_model_health_failure_rate_check" CHECK (failure_rate >= 0::double precision AND failure_rate <= 1::double precision);
alter table public."nexus_model_health" add constraint "nexus_model_health_latency_ms_check" CHECK (latency_ms >= 0::double precision AND latency_ms <= 120000::double precision);
alter table public."nexus_model_health" add constraint "nexus_model_health_model_id_check" CHECK (length(model_id) >= 1 AND length(model_id) <= 180);
alter table public."nexus_model_health" add constraint "nexus_model_health_pkey" PRIMARY KEY (model_id);
alter table public."nexus_model_health" add constraint "nexus_model_health_samples_check" CHECK (samples >= 0);
alter table public."nexus_presence" add constraint "nexus_presence_pkey" PRIMARY KEY (user_id);
alter table public."nexus_projects" add constraint "nexus_projects_id_user_id_key" UNIQUE (id, user_id);
alter table public."nexus_projects" add constraint "nexus_projects_instructions_check" CHECK (char_length(instructions) <= 4000);
alter table public."nexus_projects" add constraint "nexus_projects_name_check" CHECK (char_length(name) >= 1 AND char_length(name) <= 100);
alter table public."nexus_projects" add constraint "nexus_projects_notes_check" CHECK (char_length(notes) <= 20000);
alter table public."nexus_projects" add constraint "nexus_projects_pkey" PRIMARY KEY (id);
alter table public."nexus_provider_generation_links" add constraint "nexus_provider_generation_links_pkey" PRIMARY KEY (operation_id);
alter table public."nexus_provider_generation_links" add constraint "nexus_provider_generation_links_provider_generation_id_check" CHECK (provider_generation_id ~ '^gen-[A-Za-z0-9_-]{1,156}$'::text);
alter table public."nexus_provider_generation_links" add constraint "nexus_provider_generation_links_provider_generation_id_key" UNIQUE (provider_generation_id);
alter table public."nexus_shares" add constraint "nexus_shares_pkey" PRIMARY KEY (id);
alter table public."nexus_support_tickets" add constraint "nexus_support_tickets_body_check" CHECK (char_length(body) >= 10 AND char_length(body) <= 2000);
alter table public."nexus_support_tickets" add constraint "nexus_support_tickets_category_check" CHECK (category = ANY (ARRAY['account'::text, 'billing'::text, 'model'::text, 'bug'::text, 'privacy'::text, 'other'::text]));
alter table public."nexus_support_tickets" add constraint "nexus_support_tickets_check" CHECK ((status = 'resolved'::text) = (response IS NOT NULL));
alter table public."nexus_support_tickets" add constraint "nexus_support_tickets_pkey" PRIMARY KEY (id);
alter table public."nexus_support_tickets" add constraint "nexus_support_tickets_response_check" CHECK (response IS NULL OR char_length(response) >= 3 AND char_length(response) <= 2000);
alter table public."nexus_support_tickets" add constraint "nexus_support_tickets_status_check" CHECK (status = ANY (ARRAY['open'::text, 'in_progress'::text, 'resolved'::text]));
alter table public."nexus_support_tickets" add constraint "nexus_support_tickets_subject_check" CHECK (char_length(subject) >= 3 AND char_length(subject) <= 100);
alter table public."nexus_support_tickets" add constraint "nexus_support_tickets_user_id_request_id_key" UNIQUE (user_id, request_id);
alter table public."nexus_usage_logs" add constraint "nexus_usage_logs_cost_microusd_check" CHECK (cost_microusd >= 0);
alter table public."nexus_usage_logs" add constraint "nexus_usage_logs_pkey" PRIMARY KEY (id);
alter table public."nexus_user_settings" add constraint "nexus_user_settings_pkey" PRIMARY KEY (user_id);
alter table public."nexus_admin_model_access" add constraint "nexus_admin_model_access_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_benchmark_grant_v1" add constraint "nexus_benchmark_grant_v1_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id);
alter table public."nexus_benchmark_hold_v1" add constraint "nexus_benchmark_hold_v1_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES public.nexus_benchmark_grant_v1(owner_id);
alter table public."nexus_billing_checkouts" add constraint "nexus_billing_checkouts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
alter table public."nexus_billing_grants" add constraint "nexus_billing_grants_subscription_fkey" FOREIGN KEY (subscription) REFERENCES public.nexus_billing_subscriptions(id);
alter table public."nexus_billing_grants" add constraint "nexus_billing_grants_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
alter table public."nexus_billing_holds" add constraint "nexus_billing_holds_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
alter table public."nexus_billing_parts" add constraint "nexus_billing_parts_request_id_fkey" FOREIGN KEY (request_id) REFERENCES public.nexus_billing_holds(id);
alter table public."nexus_billing_parts" add constraint "nexus_billing_parts_source_fkey" FOREIGN KEY (source) REFERENCES public.nexus_billing_grants(source);
alter table public."nexus_billing_subscriptions" add constraint "nexus_billing_subscriptions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
alter table public."nexus_canvas_snapshots" add constraint "nexus_canvas_snapshots_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_chats" add constraint "nexus_chat_project_owner" FOREIGN KEY (project_id, user_id) REFERENCES public.nexus_projects(id, user_id) ON DELETE SET NULL (project_id);
alter table public."nexus_chats" add constraint "nexus_chats_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_core_daily" add constraint "nexus_core_daily_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
alter table public."nexus_credit_reservations" add constraint "nexus_credit_reservations_user_id_period_start_fkey" FOREIGN KEY (user_id, period_start) REFERENCES public.nexus_credit_wallets(user_id, period_start) ON DELETE RESTRICT;
alter table public."nexus_credit_wallets" add constraint "nexus_credit_wallets_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
alter table public."nexus_developer_access_v1" add constraint "nexus_developer_access_v1_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_gem_docs" add constraint "nexus_gem_docs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_gem_passage_vectors_v4" add constraint "nexus_gem_passage_vectors_v4_doc_id_fkey" FOREIGN KEY (doc_id) REFERENCES public.nexus_gem_docs(id) ON DELETE CASCADE;
alter table public."nexus_gem_passage_vectors_v4" add constraint "nexus_gem_passage_vectors_v4_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_gem_vectors_v3" add constraint "nexus_gem_vectors_v3_doc_id_fkey" FOREIGN KEY (doc_id) REFERENCES public.nexus_gem_docs(id) ON DELETE CASCADE;
alter table public."nexus_gem_vectors_v3" add constraint "nexus_gem_vectors_v3_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_gift_pro" add constraint "nexus_gift_pro_granted_by_fkey" FOREIGN KEY (granted_by) REFERENCES auth.users(id);
alter table public."nexus_gift_pro" add constraint "nexus_gift_pro_revoked_by_fkey" FOREIGN KEY (revoked_by) REFERENCES auth.users(id);
alter table public."nexus_gift_pro" add constraint "nexus_gift_pro_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);
alter table public."nexus_gift_pro_holds" add constraint "nexus_gift_pro_holds_gift_id_fkey" FOREIGN KEY (gift_id) REFERENCES public.nexus_gift_pro(id);
alter table public."nexus_gift_pro_holds" add constraint "nexus_gift_pro_holds_request_id_fkey" FOREIGN KEY (request_id) REFERENCES public.nexus_core_chat_holds(id);
alter table public."nexus_image_storage_accounts" add constraint "nexus_image_storage_accounts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_image_storage_assets" add constraint "nexus_image_storage_assets_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.nexus_image_storage_accounts(user_id) ON DELETE RESTRICT;
alter table public."nexus_knowledge_jobs" add constraint "nexus_knowledge_jobs_doc_id_fkey" FOREIGN KEY (doc_id) REFERENCES public.nexus_gem_docs(id) ON DELETE CASCADE;
alter table public."nexus_knowledge_jobs" add constraint "nexus_knowledge_jobs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_memory_snapshots" add constraint "nexus_memory_snapshots_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_presence" add constraint "nexus_presence_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_projects" add constraint "nexus_projects_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_provider_generation_links" add constraint "nexus_provider_generation_links_operation_id_fkey" FOREIGN KEY (operation_id) REFERENCES public.nexus_usage_logs(id) ON DELETE CASCADE;
alter table public."nexus_shares" add constraint "nexus_shares_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_support_tickets" add constraint "nexus_support_tickets_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_usage_logs" add constraint "nexus_usage_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."nexus_user_settings" add constraint "nexus_user_settings_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX nexus_billing_grants_user_id_ends_at_idx ON public.nexus_billing_grants USING btree (user_id, ends_at);
CREATE INDEX nexus_billing_subscriptions_user_id_idx ON public.nexus_billing_subscriptions USING btree (user_id);
CREATE INDEX nexus_chats_project_idx ON public.nexus_chats USING btree (project_id, user_id);
CREATE INDEX nexus_chats_user_id_idx ON public.nexus_chats USING btree (user_id);
CREATE INDEX nexus_core_daily_user_idx ON public.nexus_core_daily USING btree (user_id);
CREATE INDEX nexus_gem_docs_user_gem_idx ON public.nexus_gem_docs USING btree (user_id, gem_id);
CREATE INDEX nexus_gem_passage_vectors_v4_scope ON public.nexus_gem_passage_vectors_v4 USING btree (user_id, gem_id, content_hash);
CREATE INDEX nexus_gem_vectors_v3_hnsw ON public.nexus_gem_vectors_v3 USING hnsw (embedding extensions.vector_cosine_ops);
CREATE INDEX nexus_gem_vectors_v3_scope ON public.nexus_gem_vectors_v3 USING btree (user_id, gem_id);
CREATE INDEX nexus_gift_pro_user ON public.nexus_gift_pro USING btree (user_id, expires_at);
CREATE INDEX nexus_gift_pro_hold_gift ON public.nexus_gift_pro_holds USING btree (gift_id);
CREATE INDEX nexus_image_storage_assets_user_idx ON public.nexus_image_storage_assets USING btree (user_id);
CREATE INDEX nexus_knowledge_jobs_pending_scope ON public.nexus_knowledge_jobs USING btree (user_id, gem_id, created_at, doc_id) WHERE (state = 'pending'::text);
CREATE INDEX nexus_projects_owner_idx ON public.nexus_projects USING btree (user_id);
CREATE INDEX nexus_shares_user_id_idx ON public.nexus_shares USING btree (user_id);
CREATE INDEX nexus_support_queue ON public.nexus_support_tickets USING btree (status, created_at DESC);
CREATE INDEX nexus_support_user_time ON public.nexus_support_tickets USING btree (user_id, created_at DESC);
CREATE INDEX nexus_usage_logs_user_idx ON public.nexus_usage_logs USING btree (user_id, created_at DESC);
grant SELECT on public."nexus_admin_model_access" to service_role;
grant INSERT on public."nexus_benchmark_grant_v1" to service_role;
grant SELECT on public."nexus_benchmark_grant_v1" to service_role;
grant UPDATE on public."nexus_benchmark_grant_v1" to service_role;
grant INSERT on public."nexus_benchmark_hold_v1" to service_role;
grant SELECT on public."nexus_benchmark_hold_v1" to service_role;
grant UPDATE on public."nexus_benchmark_hold_v1" to service_role;
grant DELETE on public."nexus_billing_checkouts" to service_role;
grant INSERT on public."nexus_billing_checkouts" to service_role;
grant SELECT on public."nexus_billing_checkouts" to service_role;
grant UPDATE on public."nexus_billing_checkouts" to service_role;
grant INSERT on public."nexus_billing_environment" to service_role;
grant SELECT on public."nexus_billing_environment" to service_role;
grant INSERT on public."nexus_billing_grants" to service_role;
grant SELECT on public."nexus_billing_grants" to service_role;
grant UPDATE on public."nexus_billing_grants" to service_role;
grant INSERT on public."nexus_billing_holds" to service_role;
grant SELECT on public."nexus_billing_holds" to service_role;
grant UPDATE on public."nexus_billing_holds" to service_role;
grant INSERT on public."nexus_billing_parts" to service_role;
grant SELECT on public."nexus_billing_parts" to service_role;
grant UPDATE on public."nexus_billing_parts" to service_role;
grant INSERT on public."nexus_billing_subscriptions" to service_role;
grant SELECT on public."nexus_billing_subscriptions" to service_role;
grant UPDATE on public."nexus_billing_subscriptions" to service_role;
grant INSERT on public."nexus_canvas_snapshots" to service_role;
grant SELECT on public."nexus_canvas_snapshots" to service_role;
grant UPDATE on public."nexus_canvas_snapshots" to service_role;
grant DELETE on public."nexus_chats" to authenticated;
grant INSERT on public."nexus_chats" to authenticated;
grant SELECT on public."nexus_chats" to authenticated;
grant UPDATE on public."nexus_chats" to authenticated;
grant INSERT on public."nexus_core_admin_audit" to service_role;
grant SELECT on public."nexus_core_admin_audit" to service_role;
grant INSERT on public."nexus_core_chat_holds" to service_role;
grant SELECT on public."nexus_core_chat_holds" to service_role;
grant UPDATE on public."nexus_core_chat_holds" to service_role;
grant INSERT on public."nexus_core_daily" to service_role;
grant SELECT on public."nexus_core_daily" to service_role;
grant UPDATE on public."nexus_core_daily" to service_role;
grant SELECT on public."nexus_core_limits" to service_role;
grant UPDATE on public."nexus_core_limits" to service_role;
grant INSERT on public."nexus_credit_reservations" to service_role;
grant SELECT on public."nexus_credit_reservations" to service_role;
grant UPDATE on public."nexus_credit_reservations" to service_role;
grant INSERT on public."nexus_credit_wallets" to service_role;
grant SELECT on public."nexus_credit_wallets" to service_role;
grant UPDATE on public."nexus_credit_wallets" to service_role;
grant DELETE on public."nexus_developer_access_v1" to service_role;
grant INSERT on public."nexus_developer_access_v1" to service_role;
grant SELECT on public."nexus_developer_access_v1" to service_role;
grant UPDATE on public."nexus_developer_access_v1" to service_role;
grant DELETE on public."nexus_gem_docs" to authenticated;
grant INSERT on public."nexus_gem_docs" to authenticated;
grant SELECT on public."nexus_gem_docs" to authenticated;
grant UPDATE on public."nexus_gem_docs" to authenticated;
grant DELETE on public."nexus_gem_passage_vectors_v4" to service_role;
grant INSERT on public."nexus_gem_passage_vectors_v4" to service_role;
grant SELECT on public."nexus_gem_passage_vectors_v4" to service_role;
grant UPDATE on public."nexus_gem_passage_vectors_v4" to service_role;
grant DELETE on public."nexus_gem_vectors_v3" to service_role;
grant INSERT on public."nexus_gem_vectors_v3" to service_role;
grant SELECT on public."nexus_gem_vectors_v3" to service_role;
grant UPDATE on public."nexus_gem_vectors_v3" to service_role;
grant INSERT on public."nexus_gift_pro" to service_role;
grant SELECT on public."nexus_gift_pro" to service_role;
grant UPDATE on public."nexus_gift_pro" to service_role;
grant INSERT on public."nexus_gift_pro_holds" to service_role;
grant SELECT on public."nexus_gift_pro_holds" to service_role;
grant UPDATE on public."nexus_gift_pro_holds" to service_role;
grant DELETE on public."nexus_image_storage_accounts" to service_role;
grant INSERT on public."nexus_image_storage_accounts" to service_role;
grant SELECT on public."nexus_image_storage_accounts" to service_role;
grant UPDATE on public."nexus_image_storage_accounts" to service_role;
grant DELETE on public."nexus_image_storage_assets" to service_role;
grant INSERT on public."nexus_image_storage_assets" to service_role;
grant SELECT on public."nexus_image_storage_assets" to service_role;
grant UPDATE on public."nexus_image_storage_assets" to service_role;
grant INSERT on public."nexus_knowledge_jobs" to service_role;
grant SELECT on public."nexus_knowledge_jobs" to service_role;
grant UPDATE on public."nexus_knowledge_jobs" to service_role;
grant INSERT on public."nexus_memory_snapshots" to service_role;
grant SELECT on public."nexus_memory_snapshots" to service_role;
grant UPDATE on public."nexus_memory_snapshots" to service_role;
grant INSERT on public."nexus_model_health" to service_role;
grant SELECT on public."nexus_model_health" to service_role;
grant UPDATE on public."nexus_model_health" to service_role;
grant DELETE on public."nexus_projects" to authenticated;
grant INSERT on public."nexus_projects" to authenticated;
grant SELECT on public."nexus_projects" to authenticated;
grant UPDATE on public."nexus_projects" to authenticated;
grant INSERT on public."nexus_provider_generation_links" to service_role;
grant SELECT on public."nexus_provider_generation_links" to service_role;
grant DELETE on public."nexus_shares" to authenticated;
grant INSERT on public."nexus_shares" to authenticated;
grant SELECT on public."nexus_shares" to authenticated;
grant SELECT on public."nexus_shares" to service_role;
grant INSERT on public."nexus_support_tickets" to service_role;
grant SELECT on public."nexus_support_tickets" to service_role;
grant UPDATE on public."nexus_support_tickets" to service_role;
grant SELECT on public."nexus_usage_logs" to authenticated;
grant INSERT on public."nexus_usage_logs" to service_role;
grant SELECT on public."nexus_usage_logs" to service_role;
grant INSERT on public."nexus_user_settings" to authenticated;
grant SELECT on public."nexus_user_settings" to authenticated;
grant UPDATE on public."nexus_user_settings" to authenticated;
grant SELECT ("messages") on public."nexus_chats" to service_role;
grant SELECT ("user_id") on public."nexus_chats" to service_role;
grant SELECT ("gem_id") on public."nexus_gem_docs" to service_role;
grant SELECT ("id") on public."nexus_gem_docs" to service_role;
grant SELECT ("knowledge_source_hash") on public."nexus_gem_docs" to service_role;
grant UPDATE ("knowledge_source_hash") on public."nexus_gem_docs" to service_role;
grant SELECT ("user_id") on public."nexus_gem_docs" to service_role;
grant SELECT ("knowledge_semantic_allowed") on public."nexus_user_settings" to service_role;
grant UPDATE ("knowledge_semantic_allowed") on public."nexus_user_settings" to service_role;
grant SELECT ("user_id") on public."nexus_user_settings" to service_role;
create policy "Users can delete own chats" on public."nexus_chats" as permissive for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can insert own chats" on public."nexus_chats" as permissive for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can update own chats" on public."nexus_chats" as permissive for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can view own chats" on public."nexus_chats" as permissive for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "nexus_gem_docs_own_all" on public."nexus_gem_docs" as permissive for ALL to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "nexus_projects_owner" on public."nexus_projects" as permissive for ALL to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "nexus_shares_owner_delete" on public."nexus_shares" as permissive for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "nexus_shares_owner_read" on public."nexus_shares" as permissive for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "nexus_shares_owner_write" on public."nexus_shares" as permissive for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "nexus_usage_logs_owner_read" on public."nexus_usage_logs" as permissive for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can insert own settings" on public."nexus_user_settings" as permissive for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can update own settings" on public."nexus_user_settings" as permissive for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can view own settings" on public."nexus_user_settings" as permissive for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
insert into public.nexus_core_limits(id,user_requests,global_requests,user_images,global_images,user_budget_microusd,global_budget_microusd,paid_enabled) values(true,100,500,5,30,500000,2000000,false);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('nexus-private-images','nexus-private-images',false,7340032,array['image/jpeg']::text[]) on conflict(id) do nothing;