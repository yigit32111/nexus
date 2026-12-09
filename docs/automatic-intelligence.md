# Automatic Intelligence

Default chat mode is automatic. The server classifies the current user message using bounded deterministic rules, without an additional model request. It selects a deeper response profile for complex questions, expands eligible public research intent, uses a second search only when initial evidence is insufficient (except date-sensitive news), and compresses long evidence for simple tasks. Explicit fast/deep settings, manual advanced-tool mode, and web access restrictions are preserved.

Existing search privacy filters and account quotas remain active. Additional search may consume a separate Tavily credit. No automatic paid-model switching, new paid provider, native tool call, cross-account cache or semantic answer reuse. Exact answer caching remains restricted to isolated single-turn free requests with memory disabled; explicit regeneration bypasses it. Search caching is account scoped for non-fresh queries. RAG and long-history compaction already operate on relevant inputs; complex tasks gain a single-call decomposition instruction, not an autonomous external-action workflow. Prompt versions are recorded when an edited instruction field loses focus, with a maximum of 12 snapshots. Manual control of durable changes remains.

Response statistics expose search passes, cache reuse, context characters removed and selected response profile. Heuristic selection is not a guarantee that every question is classified correctly. Dates, source quality and privacy filters are best-effort.

References:
- https://docs.llmgateway.io/features/routing
- https://docs.llmgateway.io/features/caching/gateway-caching
- https://developers.openai.com/api/docs/guides/tools-web-search
- https://platform.claude.com/docs/en/build-with-claude/compaction
- https://docs.openwebui.com/features/chat-conversations/web-search/agentic-search/
- https://docs.litellm.ai/docs/router/learn/reliability
