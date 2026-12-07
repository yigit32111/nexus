# Video Engine 3.0 — transport contract
The provider-neutral job flow validates a text-to-video request against supported model capabilities, accepts only a 202 submission response, tracks the same ID on 200 status responses, avoids resubmission on uncertain outcomes, stops polling terminal states, and reads bounded MP4 content only on completed jobs. Provider-supplied URLs are not used. Tests inject an in-memory transport and a synthetic container header; this is not real video output or a decoder test. No production transport, keys, submission route, live paid access or billing settings are introduced.

Reference: https://openrouter.ai/docs/api/api-reference/video-generation/create-videos and https://openrouter.ai/docs/api/api-reference/video-generation/get-videos. Real production transport still needs durable account ownership, moderation, idempotency, atomic billing authorization and reconciliation, verified media decoding and download restrictions.

## Media retrieval cancellation
Only full HTTP 200 responses without a Content-Range header are accepted. Cancellation after response acquisition or during a blocked stream read cancels the body and rejects the result; cleanup does not wait indefinitely on an injected transport. Three synthetic regressions exercise partial responses and cancellation. This does not activate video generation or prove decoding.

## OpenRouter transport adapter
The server-side adapter uses fixed OpenRouter submission, status and content endpoints, explicit credentials, bounded JSON and request deadlines. It never follows redirects, passes callbacks, retries a submission, or forwards raw provider error bodies. Tests use injected fetch fixtures only. No caller or HTTP route is wired to it; production authorization, ownership, moderation, atomic reservation and settlement are still required.
