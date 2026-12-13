# NEXUS platform development program

This work is inspired by documented features of LLMGateway, LiteLLM, OpenRouter, LibreChat and Open WebUI. It is not an exact copy of their closed-source algorithms.

## This PR
- Actual or estimated input/output tokens per response, provider-reported model cost, cache and reasoning tokens, server latency and time to first visible stream chunk; shared metrics across paid JSON and SSE responses.
- Helpful/not helpful feedback in the user's own chats; no training or third-party transfer.
- A new independent conversation branch from a response; the original chat and project scope are preserved.
- Favorite models and a favorites filter; model access permissions are unchanged.
- Copy web sources and preserve them in Markdown exports.

Metrics are not billing records and exclude external search fees. Cached tokens appear only when reported by the provider; this version does not introduce a new response cache. Time to first token cannot be measured for JSON responses. Existing credits, access permissions and server-side limits are unchanged.

## Areas for future evaluation
| Area | Current state and requirements |
|---|---|
| Gateway API, virtual keys and team budgets | Requires new security and accounting models, key rotation, revocation, auditing and isolation. |
| Fault tolerance and automatic model switching | Existing free Auto and cooldown are preserved; paid fallback requires separate reservation/settlement design. |
| Caching | Private chat responses must not be stored in a shared cache. User isolation, TTL, deletion and provider cost must be verified. |
| Native search and multi-stage research | Existing Tavily is preserved. Paid tool calls require separate quota and cost accounting. |
| Model/prompt presets and versioning | Separate versioning could be added on top of Gems and preferences. |
| RAG and saving sources to a knowledge base | Requires access controls, source permissions, size limits and removal policy. |
| MCP and agent integrations | Requires tool permissions, external data transfer consent, network security and action approval. |
| Image/audio/video generation | Requires separate provider capabilities and credit costs. Must not be confused with existing voice chat. |
| Analytics and quality evaluation | Response metrics are in this PR; aggregate comparisons, success rates, p95 latency and quality tests are separate work. |

## References
- https://docs.llmgateway.io/features/routing
- https://docs.llmgateway.io/features/caching
- https://docs.llmgateway.io/learn/usage-metrics
- https://docs.litellm.ai/docs/
- https://openrouter.ai/docs
- https://docs.openwebui.com/features/
- https://www.librechat.ai/docs/features/message_actions
- https://www.librechat.ai/docs/features/agents
