# OpenAI special features — memory and images

OpenRouter remains the sole text chat provider. The OpenAI key stays server-side.
The new features require verified owner access, NEXUS_OPENAI_SPECIAL_ENABLED=true and their own feature flags:
- NEXUS_MEMORY_ENABLED=true: enables optional semantic recall when the user separately enables it in Memory Settings. Only approved saved entries still present in the current settings are considered for the external call. No entire history, project, Gem, attachment, or live voice context is sent. Uses text-embedding-3-small, at most eight records, one bounded request, lexical fallback. Existing nexus_user_settings.prefs stores preferences/records; no new persistent vectors, table, or migration.
- NEXUS_IMAGE_ENABLED=true: opens Image Studio from the home More menu and Admin Center. One medium-quality JPEG via gpt-image-2.6-flare, automatic provider moderation, three fixed sizes. Results are temporary in browser memory and can be downloaded; no automatic cloud image storage. Legacy /api/image remains retired.

Both features require the existing atomic daily quota/budget RPC. Memory reserves 2,000 micro-USD per external call; images reserve 250,000 micro-USD and one image quota. These are conservative quota holds, not actual provider charges; no automatic refund or retry. The image quota may be disabled in current production limits. Do not increase limits or activate billing automatically. Confirm provider model access, current prices, organization verification and budget settings before paid usage. Do not log raw prompts, keys, or image data. Tests use synthetic responses only.

Image Studio also supports single-image editing with PNG/JPEG uploads capped at 2 MiB, explicit consent, fixed output parameters, and the same shared process-local concurrency/rate gate and daily reservation as generation. Images are sent to OpenAI only on explicit submission; no cloud storage is created.
