# Dynamic Context Budget (NEXUS 5.3)

The AI-selected or explicitly selected thinking profile now controls soft UTF-8 history targets: fast 12 KB, balanced 24 KB, deep 32 KB (decimal units). Reference envelopes have a 1.4/2.2/2.2 KB soft target. At least twelve recent messages remain intact, even if they exceed the soft target. Attachments, disabled Smart Context, exact quotations, continuation and ambiguous short follow-ups bypass compaction. Relevant older excerpts are selected by existing relevance scoring and weak excerpts are dropped if the escaped reference envelope is too large. The history savings metric reports serialized UTF-8 bytes, not provider tokens or billing.

When existing evidence-compression eligibility is satisfied, the selected profile uses 2,400/3,600/6,000-character evidence targets. No change to search source ranking, date windows, source count, web permissions or retrieval providers.

Hard admission and quota rules, paid reservation estimation, model context eligibility, PDF limits and output token caps remain unchanged. This deliberately does not estimate provider tokens from bytes for paid accounting. There are no extra inference calls. Actual token savings and answer quality require paired live tests.
