# Research answer checks

This change applies to chat answers with retrieved web evidence. It does not change the model catalogue, account permissions, quotas, or payment configuration.

## Retrieval and latency

* Requests for sources from recognized institutions prefer their actual domains. The general search plan scopes the primary provider to the requested domains. Topic ranking and follow-up search use the same domain list. A short allowlist covers selected institutions and can be extended in research-grounding.ts.
* Searches with substantial topical passages from all requested origins can stop waiting on slower indexes. The existing second pass targets missing origins. The old cache namespace is retired.
* An explicit, simple lookup can bypass the planner. A rate calculation with supplied numbers can bypass automatic search. Explicit search settings and privacy filters still apply.
* The public reader extracts a numeric RFC Editor section from the same document's text edition. Existing URL, network, size and time restrictions still apply. Missing sections return no page.

## Answer review

The chat route applies the same review to JSON and streamed chat. For web-backed answers the server collects provider text before releasing content so a URL split across chunks cannot escape review. This can delay the first visible text. Provider timing and accounting still use raw provider events. Ordinary chat streams as before.

The reviewer compares generated HTTP links with the current retrieved URL set. It preserves code examples. It checks explicit citation identifiers, selected years, registry identifiers, Roman-numbered criteria, and the existing percentage and currency audit. An unverified official-source request can receive a limitation instead of an answer. Partial source coverage is disclosed. A matching field is not evidence of semantic entailment. Excerpts can omit correct information and may yield conservative rejections.

## Reproduction

Run `node --test tests/research-grounding.test.mjs` for offline regressions. For acceptance, separately compare fresh conversations with and without a direct document URL. Check the response model, actual source origins, fact-level support, elapsed time and any abstentions. No live account or paid inference is needed for the automated tests.
