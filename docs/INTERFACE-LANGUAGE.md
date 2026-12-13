# Turkish and English interface — initial rollout

Use TR/EN on the public landing page, sign-in/reset pages or Settings → General. The language is saved in this browser and synchronized between tabs. The initial server-rendered language is Turkish; a saved preference is applied after hydration. The interface updates in place, without modifying chats, model IDs, quotas, account settings or authentication.

The initial rollout covers public landing, sign-in and reset, core chat navigation, composer, model picker, quick actions and general settings. Not all advanced pages, dynamic provider messages, help/plans, admin, memory settings or workspace tools have been localized yet. The language preference changes interface labels, not model answer language. No external translation API is used.

Translations live in lib/core/interface-language.ts. Use explicit interface labels only; do not translate user content, IDs, routes or authorization decisions.
