# Infrastructure Autopilot

Public architecture references: LLMGateway routing and features (https://llmgateway.io/features, https://docs.llmgateway.io/features/routing); OpenRouter provider routing (https://learn.openrouter.ai/courses/control-routing/provider-selection); LiteLLM router (https://docs.litellm.ai/docs/routing); OpenAI web tools and prompt caching (https://developers.openai.com/api/docs/guides/tools-web-search, https://developers.openai.com/api/docs/guides/prompt-caching); Claude context management (https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-tool-context); Open WebUI RAG and research (https://docs.openwebui.com/features/chat-conversations/rag/, https://docs.openwebui.com/features/chat-conversations/web-search/agentic-search/).

Implemented in this package:
- Read-only infrastructure status rows, automatic server policy regardless of legacy optimization switches. User web privacy and explicit request controls remain.
- Health-adjusted model ranking and temporary cooldown from observed latency and transient failures; process-local only. Free-only Auto and capability/cost guard retained.
- Expanded public freshness intent, source diversity and keyword coverage before at most one follow-up search; no extra model classifier request.
- Preserve source evidence and original model attribution on failed fallback.
- Unit and browser regression coverage.

Already implemented: quota and credit reservations, model catalog, provider timeout, retry, cost telemetry, text capability guards, isolated search/response caches, contextual answer refinement, document retrieval, history compaction, prompt versions, manual workflows, research source panel, SSE and JSON response paths, projects, authentication and artifact generation.

Not implemented by this package: autonomous tool-call loops, native provider web search, full-page external fetch, embedding/vector retrieval and learned reranking, semantic answer cache, provider-specific prompt cache controls, distributed Redis health state, external developer API/virtual keys, organization RBAC, batch jobs, webhook delivery, image/audio/video generation, OCR for scanned PDFs, structured-output repair, automatic evaluation with a second model, enterprise SSO, multi-region and zero-data-retention guarantees. These require separate verified integrations, access design, or cost controls. No new paid providers or fees are enabled.

Status rows describe configured software behavior rather than live provider health. Source quality and intent remain heuristics rather than guarantees.
