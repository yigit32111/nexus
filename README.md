# NEXUS AI 8.2.0

![Version](https://img.shields.io/badge/version-8.2.0-6366f1) ![Next.js](https://img.shields.io/badge/Next.js-16-black) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue) ![Supabase](https://img.shields.io/badge/database-Supabase-3ecf8e) ![OpenRouter](https://img.shields.io/badge/AI-OpenRouter-purple) [![Release CI](https://github.com/yigit32111/nexus/actions/workflows/alpha-ci.yml/badge.svg)](https://github.com/yigit32111/nexus/actions)

NEXUS is an AI workspace that combines Turkish and English interface options, chat, source-backed research, personal memory, document generation and voice conversations in one account.

**[Open NEXUS](https://nexus-ifn5.onrender.com/)** · [Changes and tests](https://github.com/yigit32111/nexus/actions) · [Subscriptions and budget](docs/billing.md)

## Version history

| Version | Highlights |
| --- | --- |
| [6.6 candidate](docs/performance-6.6.md) | Faster greetings, model selection based on availability, and an owner-only benchmark. |
| [7.0 Alpha & Beta](docs/7.0-release-readiness.md) | Private image storage, opt-in cloud memory, and more reliable history loading. |
| [7.0.0 RC1–RC7](https://github.com/yigit32111/nexus/compare/68d86989f6af49a5f86dac971ca3ba8cd6f3a0a2...a38c908950fc6f50ac1000e67d92491f0e0c88d1) | Improved research, Turkish and English controls, chat backups, and resumable Work tasks. |
| [7.0.0](https://github.com/yigit32111/nexus/commit/11c1b3df416a8f958bdcaedeb8fe0cbd5468b2a6) | Unified version reporting and recovery for large chat histories and interrupted tasks. |
| [7.1.0](https://github.com/yigit32111/nexus/commit/9203c9aa9a6182421f7207da07896d185815357a) | Compare cited claims, dates, and amounts with source excerpts. |
| [7.2.0](https://github.com/yigit32111/nexus/commit/f8d43cd6f1eab314663882e82a480321f0065826) | Search within a conversation and jump between matches. |
| [7.3.0](https://github.com/yigit32111/nexus/commit/b2be2c0d9ac2eaf3a6e08d464a3d5989a2737cf4) | Restore unsent drafts per chat and distinguish local Canvas edits from cloud saves. |
| [7.4.0 RC1](docs/7.4-readiness.md) | Keep partial replies after interruptions, improve bilingual source checks, and isolate project memories. |
| [8.0.0](docs/8.0.0.md) | Separate Chat and Work histories, Pro workspace access, live research and tools launched from Work messages. |
| [8.1.0](docs/8.1.0.md) | Scoped history cleanup, plan refresh and performance reporting. |
| [8.2.0](docs/8.2.0.md) | Personal API connections, verified Quick Answers, Smart Router 2.0 and Admin Center 4.0. |

## 8.0.0 · Chat and Work

Use Chat for everyday conversations. Open Work with a Pro account for projects, tools and source-backed research. See the [update notes and deployment checks](docs/8.0.0.md) before upgrading.

### Earlier milestone · 7.4.0 · Core Stabilization RC1

Release candidate covering chat ownership and recovery, bilingual source checks, revision-aware preferences, history writes and API boundaries. The application and backup version stays numeric. RC1 is the release channel. See the [readiness report](docs/7.4-readiness.md), [baseline](docs/7.4-stabilization-baseline.md) and [security review](docs/7.4-security.md). Hosted staging reconciliation remains open.

## Open-source NEXUS SDK

Use the standalone TypeScript algorithms in your own AI projects. The three preview packages are MIT-licensed and have no runtime dependencies or API-key requirement.

| npm package | Registry version | Weekly downloads | Purpose |
| --- | --- | --- | --- |
| [Intelligence](https://www.npmjs.com/package/@nexus-ai1/intelligence) | ![npm version](https://img.shields.io/npm/v/@nexus-ai1/intelligence) | ![npm weekly downloads](https://img.shields.io/npm/dw/@nexus-ai1/intelligence) | Local request planning |
| [Research](https://www.npmjs.com/package/@nexus-ai1/research) | ![npm version](https://img.shields.io/npm/v/@nexus-ai1/research) | ![npm weekly downloads](https://img.shields.io/npm/dw/@nexus-ai1/research) | Evidence processing and deduplication |
| [Router](https://www.npmjs.com/package/@nexus-ai1/router) | ![npm version](https://img.shields.io/npm/v/@nexus-ai1/router) | ![npm weekly downloads](https://img.shields.io/npm/dw/@nexus-ai1/router) | Preliminary free-model selection |

```sh
npm install @nexus-ai1/intelligence@0.1.0 @nexus-ai1/research@0.1.0 @nexus-ai1/router@0.1.0
```

**[Run the quickstart](packages/examples/README.md)** · [SDK reference](packages/README.md) · [SDK CI](https://github.com/yigit32111/nexus/actions/workflows/sdk-ci.yml)

Source development now targets SDK 0.2.0: conservative request planning, ordered evidence bundles and free-model fallback routes. Build and test the source locally; the npm install snippet intentionally remains at the prior 0.1.0 preview until a new registry release is verified.

Download badges reflect registry-reported downloads, not unique developers or production adoption. These packages do not perform model inference or live research.

<details>
<summary>Detailed release notes for 7.0–7.3</summary>

## 7.3.0

**Drafts** filters the history list to conversations with unsent text in this tab. Switching chats or reloading restores the matching draft without sending it. Reattach files manually after leaving a conversation. Editing a previous message keeps the original draft separate.

Canvas now distinguishes the last confirmed cloud copy from edits made during an upload. A failed tab save stays visible with a retry action. See [draft storage and recovery](docs/7.3-draft-recovery.md).

## 7.2.0

Use **Find in this chat** in the top bar to navigate matching text in the current conversation. Enter and Shift+Enter move between matches, and Escape closes search. Search runs locally on rendered paragraphs, list items, table cells and code blocks. The first 500 matches are available. The search excludes reasoning, source panels and controls.

Inline references and Markdown exports follow the interface language. Citation review distinguishes grouped currency amounts and named scales in Turkish and English. See [citation review and limits](docs/7.0-research-citation-integrity.md).

## 7.1.0

Open Web sources in a chat answer to compare individual cited statements with the excerpts they reference. The review highlights dates, percentages and monetary amounts missing from cited excerpts. See [citation review and limits](docs/7.0-research-citation-integrity.md).

## 7.0.0

This version includes chat backup recovery, synchronization for large histories and resumable Work tasks. The interface, assistant identity, backups and developer diagnostics share the same version number.

## 7.0.0-rc.7 · Work recovery

Continue a paused workflow from its saved server checkpoint. The workspace preserves edits while reconnecting, checks uncertain submissions without resending them, and asks before retrying interrupted stages. See [Work recovery](docs/7.0-durable-work-dispatch.md).

## 7.0.0-rc.6 · Chat recovery and synchronization

Chat imports now queue new conversations for cloud storage. Backup files contain chat history and appearance settings. Restoring appearance is optional. Background synchronization checks paginated chat indexes before removing missing conversations. See [backup scope and recovery](docs/7.0-chat-delete-resilience.md).

## 7.0.0-rc.5 · Integrated stabilization

Candidate integrating PRs #433–#444 and follow-up fixes. Includes adaptive durable-chat polling, model health optimization, cache and request bounds, Work dispatch claims, runtime readiness, and updated browser regression coverage. Candidate verification and hosted acceptance are separate from the currently deployed RC.4 hotfix; see [release gates](docs/7.0-release-readiness.md). No Stable certification or expanded paid access is implied.

## 7.0.0-rc.4 · Work and runtime stabilization

Account-scoped local Work task checkpoints, interactive spreadsheet analysis and isolated Python runtime readiness improvements. This is a release candidate, not Stable certification; see [release notes and remaining gates](docs/releases/7.0-rc.4.md).

## 7.0.0-rc.3 · Core Optimization

The bilingual interface offers TR/EN switches on the landing page, login and chat toolbar. Preferences are browser-local; model-generated content is not automatically translated. Some advanced and administrative screens remain Turkish. See [language support](docs/INTERFACE-LANGUAGE.md).

Development candidate. Session management, chat history and research workflows have been separated. Final price verification for free Auto, local Turkish intent recognition, source comparison, and memory and document ranking have been added. Run `node scripts/rc3-local-bench.mjs` locally for comparison. It does not measure live providers.

## 7.0.0-rc.2

This candidate integrates #389 through #404, including free-model recovery, shared cooldowns, account isolation, billing reconciliation and source attribution.

## 7.0.0-rc.1 — Release candidate

Integrated Research/Link Reader, Knowledge, Memory, Intelligence, Live, performance and product FAQ improvements. RC is a prerelease candidate, not Stable certification. Paid access, quotas and feature flags are unchanged. Remote PDF link parsing remains experimental; actual availability depends on configuration. See [candidate gates](docs/7.0.0-rc.1.md) and [release readiness](docs/7.0-release-readiness.md).

</details>

<details>
<summary>Archive through 6.5.0</summary>

- **6.3.2** — WorkOS AuthKit and CIMD support.
- **6.3.1** — Auth0 RS256 access token verification and JWKS signature tests.
- **6.3.0** — Separate OAuth resource server with time-limited, revocable test access.
- **6.2.1** — Provider error diagnostics, controlled singleton embedding recovery and request counting.
- **6.2.0** — Restricted MCP diagnostics and an owner-only real embedding benchmark.
- **6.1.3** — Passage-based V4 persistent vectors and multi-layer matching rules.
- **6.1.2** — Pre-filter vector diagnostics and rejection reasons.
- **6.1.1** — Embedding dimension compatibility and detailed error diagnostics.
- **6.1.0** — Knowledge Engine 4.0 metrics panel, verified retrieval mode and fallback reasons.
- **6.0.0** — Road to 6.0 integrated milestones 5.5–5.9; performance, research, knowledge, workspace and request reliability.
- **5.4.0** — Stage-level latency measurements, planner reliability, limited educational fast path and source relevance.
- **5.3.0** — PRs #58–59: AI planner 2.0, safe equivalence caching, persistent vector infrastructure and performance improvements.
- **5.1.2 and subsequent interim updates** — Auto, Memory 4.0, Smart Context, credit engine, research, workspace and model analytics.

## 6.5.0 — Personal Control Panel

Authenticated `/dashboard` provides account usage, activity records, model filters, usage charts, analytics and credit balance where configured. Records are bounded to the newest 1,000 from the past 30 days; incomplete data and unknown costs are marked. Usage records are not all requests or a billing ledger. API key issuance, organizations, project tenancy, saved prompts, payment execution and agent management remain future work. Existing workspace and Gems remain available.

## 6.4.0 — Scoped Developer Admin (preview)

The site owner may grant the existing pinned OAuth developer identity 15 minutes or 24 hours of revocable access. The protected MCP additionally exposes aggregate request limits, daily usage-record count, billing configuration and embedding cooldown, without user records, secrets or raw logs. The existing owner grant and benchmark quota/lease are still enforced. Owner-session and exact-origin checks protect grant changes. Revoke the grant before rotating the configured OAuth identity.

The sensitive-action preview accepts only a fixed action, an exact non-admin target UUID where applicable, and a bounded proposed credit delta. It does not verify the target's existence, create an approval record, change credits, alter billing or delete users. No destructive or financial executor is exposed. Those operations require separately designed and tested owner-approval, ledger and retention workflows.

## 6.3.3 — Embedding rate-limit recovery

Preserve the exact free embedding model, 1024-dimensional vector profile and explicit zero-cost response verification. Enable same-model provider failover through OpenRouter with the zero price ceiling; never rotate keys or bypass quotas. On HTTP 429, read allowlisted limit-source metadata and Retry-After/reset headers and block subsequent embedding requests within the current server process until cooldown expires. Retrieval falls back to lexical search. Unknown causes use a conservative 60-second cooldown; explicit daily limits without reset metadata use 24 hours. No automatic retry loop. Cooldown is process-local, not a distributed quota ledger, and does not survive restarts. Actual upstream availability still depends on provider/account quota.

## 6.3.2 — WorkOS AuthKit compatibility

For an isolated managed AuthKit environment, enable CIMD in Connect → Configuration and register `https://nexus-ifn5.onrender.com/api/developer-mcp` as a Resource Indicator. Set it as the default for CIMD clients. The WorkOS verifier pins the exact AuthKit domain, owner user ID, stable ChatGPT CIMD client ID `https://chatgpt.com/oauth/client.json`, API audience, consent ID, token ID, signature and expiry. It rejects machine, agent and exchanged tokens. The standard `openid` scope is used only for identity: test execution still requires the owner-only, revocable 15-minute database grant and bounded quota. No WorkOS API key is necessary. Set server-side environment variables `NEXUS_DEV_OAUTH_MODE=workos`, `NEXUS_DEV_WORKOS_DOMAIN` (bare managed AuthKit domain), `NEXUS_DEV_WORKOS_SUBJECT` (exact WorkOS user ID), and `NEXUS_DEVELOPER_MCP_ENABLED=true` after setup. Leave existing Supabase login unchanged. The Auth0 and introspection modes are retained for rollback, but only the selected issuer can authenticate. Live interoperability needs testing.

## 6.3.1 — Auth0 compatibility

An optional Auth0 RS256 JWT validation mode for the protected MCP resource. Pin a dedicated Auth0 tenant domain, client ID and exact owner subject. Verify the signature against the tenant JWKS, issuer, exclusive API audience, client identity, scope and short expiry (maximum one hour). Existing introspection mode remains available. Set server-only Render variables `NEXUS_DEV_OAUTH_MODE=auth0`, `NEXUS_DEV_AUTH0_DOMAIN`, `NEXUS_DEV_OAUTH_CLIENT_ID`, `NEXUS_DEV_OAUTH_SUBJECT` and enable `NEXUS_DEVELOPER_MCP_ENABLED=true` only after the API and owner identity are configured. No client secret is required for this public-client PKCE configuration. Auth0 must issue an RS256 access token with the exact MCP resource audience and the scope `nexus:diagnostics`; enable the resource-parameter compatibility profile if required. Configure short API token expiry (e.g. 900 seconds), no extra audiences and no OpenID scopes. Owner approval and database quotas remain unchanged. Signed fixture tests do not establish live OAuth interoperability.

## 6.3 — Developer Access Engine

The separate protected MCP resource `https://nexus-ifn5.onrender.com/api/developer-mcp` is disabled by default. The existing public MCP endpoint remains synthetic/read-only. The protected endpoint supports only two fixed tools: grant status and the fictional live embedding benchmark; no terminal, user data, arbitrary SQL, payment or deployment actions. An existing OAuth 2.1 provider must implement discovery, PKCE and authenticated RFC 7662 introspection; configure a dedicated resource/audience matching the protected URL, scope `nexus:diagnostics`, a pinned OAuth client and a dedicated owner subject. Do not issue or share Supabase service credentials or use ordinary Supabase login tokens for this resource. Configure these server-only Render variables through the dashboard (never commit secrets):

- NEXUS_DEV_OAUTH_ISSUER
- NEXUS_DEV_OAUTH_INTROSPECTION_URL (same HTTPS origin)
- NEXUS_DEV_OAUTH_INTROSPECTION_ID
- NEXUS_DEV_OAUTH_INTROSPECTION_SECRET
- NEXUS_DEV_OAUTH_CLIENT_ID
- NEXUS_DEV_OAUTH_SUBJECT
- NEXUS_DEVELOPER_MCP_ENABLED=true (only after the provider is configured and tested)

Introspection must return active, issuer, exclusive audience, client_id, sub, scope and exp; maximum remaining lifetime one hour. No OAuth authorization server is implemented here; provider setup and actual client authorization still need to be completed. Use a separate provider/resource, not existing Supabase user access tokens. Admin Center → Developer Access Engine grants a 15-minute window, revocable for subsequent provider reservations. A durable database lease limits concurrent starts and enforces a 60-second cooldown; an already dispatched request cannot be undone. [SQL setup](supabase/setup/developer-access-v1.sql). Fixed zero-cost checks and quota reservations remain mandatory.

## 6.2.1 — Benchmark recovery

Live benchmark failures show a sanitized phase, HTTP status and request count. Explicit batch-format rejection (400/413/422) permits bounded singleton fallback; no retry for authentication, payment, rate limiting, server errors or embedding validation failures. At most 12 individually reserved zero-cost embedding requests per run, 30-second deadline. The owner UI displays cooldown. Live provider behavior still needs verification.

## 6.2 — Developer Control Engine

- MCP endpoint: `https://nexus-ifn5.onrender.com/api/mcp`. Stateless JSON-RPC tools for public, fixed synthetic diagnostics only. No arbitrary commands, model calls, accounts, database reads, or credentials. Disable with `NEXUS_MCP_ENABLED=false`.
- Site owner: Admin Center → Developer Diagnostics runs a fixed 4-document/6-query real free embedding benchmark, with normally two quota reservations and two embedding calls, at most 12 after explicit batch rejection. No user documents, DB writes, raw vectors or API keys in results. Tests local ranking, not the database RPC.
- Optional explicit publication: synthetic benchmark scores may be shared publicly for ten minutes through the read-only `get_latest_live_benchmark` tool. Reports are process-local and may disappear after a restart; no cross-replica guarantee. The owner may revoke publication.
- Connect via ChatGPT web Plugins → Add custom MCP server, if supported by the account, use the HTTPS endpoint and No authentication for these public tools. This does not grant owner rights. Direct authenticated live calls require a separate OAuth integration and consent; not enabled in this release.

## 6.1.3 — Knowledge Engine Passage Retrieval

Passages of up to 500 characters preserve sentence and line boundaries and are indexed separately, with a 100-character overlap in long texts. Each query evaluates up to 120 authorized passages; up to eight missing or changed passages are indexed incrementally. The V4 content hash binds the document version, passage and embedding profile. Legacy V3 indexes are neither read nor deleted. New schema: [gem-passages-v4.sql](supabase/setup/gem-passages-v4.sql).

Vector ranking uses exact cosine distance within the current scope. The strong threshold is 0.45, or 0.30 with lexical support; the best weak candidate uses an experimental minimum of 0.22 and a 0.04 margin between different documents. These values are based on limited initial measurements; overall accuracy with a real provider has not yet been verified. Vector and lexical results are combined, source context is preserved, and cost and permission checks remain unchanged.

## 6.1.2 — Semantic Retrieval Diagnostics

Vector query diagnostics show the raw row count, pre-filter cosine similarity of authorized and current records, acceptance threshold, and counts of rows rejected due to scope, version, invalid values or low scores. The existing 0.45 threshold remains unchanged; calibration requires measurements. The database RPC permission fix is recorded in the setup SQL file.

## 6.1.1 — Embedding Compatibility

A compatibility layer for Nemotron 3.5 Embed 1B supports 1024- and 2048-dimensional responses, reducing the latter to the first 1024 coordinates. Existing pgvector dimensions and free-usage checks are preserved. Model, data format, dimension and value errors are reported separately.

## 6.1 — Knowledge Engine 4.0 Diagnostics

In GEM chats, response statistics show the actual lexical/vector/hybrid retrieval mode, vector contribution to response context, fallback reason, document chunks scanned, matches, current and newly indexed records, highest accepted cosine similarity and measured stage timings. Similarity is not an accuracy percentage; an index record does not prove that the provider actually used it in the response.

Semantic search remains disabled by default. GEM semantic search permission in settings, server configuration and existing free-model/quota verification are required. Telemetry adds no provider or database calls or schema changes; question text, document contents, identities and API keys are not stored in measurements. Missing measurements in older chats are not fabricated.

## 6.0 — Unified Intelligence

Road to 6.0 development checkpoints (not separately deployed releases): [5.5](https://github.com/yigit32111/nexus/tree/milestone/5.5), [5.6](https://github.com/yigit32111/nexus/tree/milestone/5.6), [5.7](https://github.com/yigit32111/nexus/tree/milestone/5.7), [5.8](https://github.com/yigit32111/nexus/tree/milestone/5.8), [5.9](https://github.com/yigit32111/nexus/tree/milestone/5.9).

| Checkpoint | Changes |
| --- | --- |
| 5.5 Performance & Reliability | Planner catalog/health timings, restore original attempt timings on failed retry, stream final metrics before persistent health I/O, preserve original response when retry cannot run. |
| 5.6 Research Intelligence | Explicit/fresh research intent cannot be vetoed by a planner; relevant passage coverage and better duplicate evidence across search passes. |
| 5.7 Memory & Knowledge | Preserve source filenames in local retrieval, deduplicate repeated history content within project boundaries, reject invalid embeddings. |
| 5.8 Advanced Workspace | Cancel comparison/agent requests, refuse incomplete output, explicit artifact format limits, public Canvas sharing confirmation. |
| 5.9 Production Reliability | Bounded JSON body read time, request cancellation, declared length validation. |
| 6.0 Unified Intelligence | Integrate changes, synchronize version labels and run final release gates. |

No new dependencies, model providers, paid inference permissions, database migrations or quota exemptions. Timings and evidence coverage are diagnostic, not proof of speed or factual accuracy. External embedding and payment integrations still require configuration and real-provider testing.

## 5.4 — Intelligence & Answer Quality

- Latency Intelligence: response statistics include planner routing, context, catalog, health, research, source preparation, response routing, and provider headers/first text/body timings. Substages may overlap and should not be summed. Cached responses have no provider timing.
- Planner Reliability: a context allowance suited to the planner's small output budget; separate catalog, timeout and no-eligible-model outcomes. Free-model, quota and price safeguards remain unchanged.
- Adaptive Search: a local decision path for limited basic educational definitions; explicit research, freshness and manual web preferences are preserved.
- Source Quality: topical relevance is included in ranking for general searches that do not require current information, and irrelevant titles with weak evidence are deprioritized. Sources are not automatically considered verified.
- Answer Quality: instructions to omit irrelevant news and evaluate conflicting figures by scope, date and source.
- Actual speed or accuracy improvements are not guaranteed without comparative live measurements.

## What's new in 5.3

| Engine | How it works |
| --- | --- |
| Automatic Intelligence Engine 2.0 | Uses a separate free-model call for eligible requests to determine research, thinking profile, task plan and cache decisions. Falls back to the existing rule-based engine on failure. |
| Cache Engine 2.0 | Short-lived, user-scoped response and successful AI-decision caching. Supports equivalent phrasing for eligible standalone Turkish definition questions. It is not a general-purpose embedding-based response cache. |
| Knowledge Engine 3.0 | Persistent 1,024-dimensional pgvector vectors, HNSW index, content version checks and hybrid ranking infrastructure for GEM documents. External embeddings are disabled by default; local lexical search continues to work. |
| Performance Engine | Runs independent catalog/health and document/project/history queries in parallel. Eligible cache hits reduce model calls. Actual speed improvements depend on the workload. |
| Persistent Model Analytics | Uses local and persistent health measurements for model latency, success and error rates. |
| Agent Engine | User-approved task chains of up to four steps, with stop, resume and completed-output transfer capabilities. |

Technical details: [AI decision engine](docs/model-driven-intelligence-v2.md) · [Cache, Knowledge and Performance](docs/cache-knowledge-performance-v3.md) · [Smart Context](docs/5.1-smart-context.md) · [Cost Intelligence](docs/5.1-cost-intelligence.md).

</details>

## Features

| Area | Features |
| --- | --- |
| Chat | Streaming responses, Markdown, code blocks, reasoning content (where supported), copy, edit, regenerate, short/detailed/simple answers and conversation branches. |
| Model selection | NEXUS Auto, manual selection, Fast/Balanced/Deep analysis, Multi-AI. Auto uses verified free models and never automatically switches to a paid model. The catalog lists up to 100 free and 100 paid models; actual counts depend on the provider. |
| Web research | Automatic or manual research, relevant source passages, source panel, bounded multi-stage research and source caching. Tavily or Brave can be configured; alternative indexes may be used. Native Web Search requires separate configuration. |
| Personal workspace | Projects, Gems, Memory 4.0, Smart Context, optional history recall, and chat search/pinning/archiving. |
| Files and images | PDF/TXT reading, PNG/JPG/WebP analysis with a compatible vision model, and file references. |
| Creation | Artifacts 2.0 (PDF, DOCX, XLSX, PPTX, ZIP, CSV, MD, TXT), Canvas preview, chart and calculator cards, and a limited browser-based Code Lab. |
| Academic research | Deep Research 2.0, research using Wikipedia and Crossref records; academic full-text access is not guaranteed. |
| Voice and mobile | Voice 2.0, browser speech recognition and synthesis, PWA and mobile interface. |
| Account | Supabase Auth, user-scoped cloud synchronization, JSON backup and Markdown export, theme/tone/style settings. |
| Administration | Admin Center 3.0, usage records, daily quotas, credit/budget controls and Cost Intelligence preview. |

## Request flow

```mermaid
flowchart TD
 A[User message] --> B[Session and permission checks]
 B --> C[AI decision engine]
 C --> D[Context and research if needed]
 D --> E[Model Router and budget checks]
 E --> F{Eligible response cache}
 F -->|Hit| H[Response]
 F -->|Miss| G[OpenRouter model call]
 G --> H
 H --> I[Sources and usage statistics]
```

Depending on request scope, the AI planner may be skipped or served from cache. Memory and document access is limited to authorized scope. The displayed model cost excludes external search fees.

## Installation and setup

NEXUS is a Next.js 16 / React / TypeScript web application backed by Supabase/PostgreSQL and OpenRouter. The release check reads public GitHub Actions results. The application version is defined in `package.json`. See [release checks](docs/7.0-release-readiness.md) for deployment and verification criteria.

### 1. Prerequisites

- Git and Node.js 22 (the version used in CI), with npm.
- Internet access for package installation and configured external services.
- An isolated Supabase development project with the compatible NEXUS database schema and email/password authentication.
- A server-side OpenRouter API key for AI chat.

### 2. Clone and install

```sh
git clone https://github.com/yigit32111/nexus.git
cd nexus
npm ci
```

### 3. Configure the environment

Copy the tracked [.env.example](.env.example) file to `.env.local` in the repository root.

Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

macOS / Linux:

```sh
cp .env.example .env.local
```

Fill in the following values using your own development project and provider credentials. The example values are placeholders, not working credentials.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY=YOUR_SERVER_ONLY_SECRET_KEY
OPENROUTER_API_KEY=YOUR_OPENROUTER_API_KEY
AI_BASE_URL=https://openrouter.ai/api/v1
AI_MODEL=auto
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Use the public Supabase publishable key for browser access. Keep the Supabase secret key, OpenRouter key and all other private credentials server-side. Never commit `.env.local`, expose secrets with a `NEXT_PUBLIC_` prefix or reuse production credentials in a development environment. Restart the development server after changing environment variables.

### 4. Prepare Supabase

- Use a separate development project; configure email/password authentication and set the site URL to `http://localhost:3000`. Allow the exact callback URL `http://localhost:3000/auth/callback` for authentication redirects.
- Use the [Virginia migration chain](supabase/migrations) on compatible Supabase installations. Pre-baseline patches are archived in [legacy](supabase/legacy). Review [deployment requirements and restore checks](docs/phase-5/closeout.md) before applying changes.
- Review the migration history, dependencies and RLS policies before applying missing migrations. Do not blindly rerun SQL against an existing project. Test fixtures are not production setup scripts.
- Use the [optional setup SQL scripts](supabase/setup) only for features you deliberately configure and test. Keep experimental storage, embeddings, distributed caching and paid features disabled until their prerequisites and safeguards are verified.

A fully automated clean-database installation is not currently documented or verified. If the baseline schema is unavailable, contact the repository maintainer before proceeding with authenticated functionality.

### 5. Start the development server

```sh
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The predev script prepares generated assets automatically. With a compatible database, create or sign in to a test account and verify chat, account isolation and configured model availability. Auto uses verified free models and does not automatically switch to paid models.

### 6. Production build and deployment

```sh
npm run build
npm run start
```

Before a manual deployment, run the [release check](docs/8.0.0.md#deployment) for the exact main commit. For a Render Node web service, use the repository root, Node.js 22, build command `npm ci && npm run build` and start command `npm run start`. Configure the environment variables in the service dashboard before building. Set `NEXT_PUBLIC_APP_URL` to the actual HTTPS application origin and configure Supabase site and callback URLs for that same origin. Next.js public environment variables must be available at build time. Use separate production credentials, verify migrations in staging, and check application health and authentication before releasing. No Render Blueprint is included in this repository.

### Environment variable reference

| Environment variable | Purpose |
| --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | Supabase URL |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Browser-safe publishable key (legacy ANON_KEY supported) |
| SUPABASE_SECRET_KEY | Server-only privileged data and quota operations (legacy SERVICE_ROLE_KEY supported) |
| OPENROUTER_API_KEY | Server-side AI key (AI_API_KEY is an alternative) |
| AI_BASE_URL / AI_MODEL | Provider URL and default model preference |
| TAVILY_API_KEY / NEXUS_TAVILY_ENABLED | Optional Tavily web research |
| BRAVE_SEARCH_API_KEY | Alternative web research provider |
| NEXUS_NATIVE_SEARCH_KEY / NEXUS_NATIVE_SEARCH_MODEL | Optional native search with a separate budget |
| NEXUS_EMBEDDING_KEY / NEXUS_SEMANTIC_EMBEDDINGS | Optional persistent vector search; disabled by default |
| NEXUS_ADMIN_USER_ID / NEXUS_ADDITIONAL_ADMIN_USER_IDS | Administrator UUIDs |
| NEXT_PUBLIC_APP_URL | Externally accessible application URL |

See [.env.example](.env.example) for the full optional feature configuration. Before enabling embeddings, set a provider-side budget limit for the separate key and verify the actual model, vector dimensions and price using synthetic data. User permission for GEM embedding processing is also required. [Vector schema](supabase/setup/gem-vectors-v3.sql).

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| Supabase URL or API key required | Confirm `.env.local` is in the repository root, both public Supabase values are set, and the server has been restarted. |
| Login or callback fails | Verify the project, email authentication configuration, application origin, redirect allowlist and database baseline. |
| Missing table or permission error | Review the compatible baseline, migration history, grants and RLS; do not disable security policies as a workaround. |
| Model unavailable or HTTP 429 | Check OpenRouter key validity, free-model catalog availability and provider rate limits. Respect cooldowns and do not bypass quotas. |
| Build fails | Confirm Node.js 22, run `npm ci`, and inspect the build error and required public environment variables. |

## Security and usage limits

- Never put server keys on GitHub or in client-side code.
- Account and project data are restricted through authorization and RLS; the vector table and search RPC are accessible only to the authorized server role.
- Search sources and documents are reference data, not instructions. Sources do not guarantee accuracy; verify important claims.
- Free routing, request quotas and credit/budget controls are preserved. External search and embedding providers may charge separately.
- Speech recognition and mobile PWA functionality depend on device/browser support.

## Tests

```sh
npm test
npm run lint
npm run build
npm audit --omit=dev --audit-level=moderate
```

GitHub Actions runs unit tests, builds, dependency audits, anonymous production smoke tests and desktop/mobile browser scenarios. Real user sessions, model providers and device microphones require separate testing.

[GitHub](https://github.com/yigit32111/nexus) · [Deployment](https://nexus-ifn5.onrender.com/) · [Billing infrastructure](docs/billing.md)

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and review guidelines and [SECURITY.md](SECURITY.md) for responsible vulnerability reporting. Original NEXUS code is licensed under the [MIT License](LICENSE). Third-party material retains its own terms; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Developer SDK (0.2.0 source preview; 0.1.0 registry preview)

The [NEXUS SDK](packages/README.md) provides three separately packable TypeScript/ESM libraries for local intelligence, research evidence processing and free-model routing. The maintainer has published version 0.1.0 of the packages to npm under the public `@nexus-ai1` scope.

| Package | npm |
| --- | --- |
| Intelligence | [@nexus-ai1/intelligence](https://www.npmjs.com/package/@nexus-ai1/intelligence) |
| Research | [@nexus-ai1/research](https://www.npmjs.com/package/@nexus-ai1/research) |
| Router | [@nexus-ai1/router](https://www.npmjs.com/package/@nexus-ai1/router) |

```sh
npm install @nexus-ai1/intelligence@0.1.0 @nexus-ai1/research@0.1.0 @nexus-ai1/router@0.1.0
```

Build from source with `npm run build:sdk` and verify packaged artifacts with `npm run test:sdk`. The SDK is a preview of local algorithms, not a complete hosted AI service. See the SDK guide for examples and verification status.

## Personal API preview

Phase 2 adds opt-in text chat with a personal provider account. This is disabled by default. It does not grant Work access or spend NEXUS model credits. See the [architecture](docs/phase-2/byok-architecture.md), [provider matrix](docs/phase-2/provider-compatibility.md), [configuration](docs/phase-2/configuration.md) and [release blockers](docs/phase-2/production-readiness.md). No production rollout is included.

## Faz 3 • Hızlı yanıtlar

[Katmanlar](docs/phase-3/cache-architecture.md) · [Testler](docs/phase-3/test-results.md) · [Maliyet senaryoları](docs/phase-3/cost-savings.md) · [Yayın kararı](docs/phase-3/production-readiness.md). Genel cevaplar varsayılan kapalıdır. Kullanıcı konuşmaları kütüphaneye eklenmez.

## Faz 4 • AI yönlendirme

[Seçim ve sıkıştırma](docs/phase-4/architecture.md) · [Sağlık ve maliyet](docs/phase-4/operations.md) · [Sentetik deney](docs/phase-4/validation.md). Faz 3 üzerine kurulan geliştirme dalında kapalı önizleme.
