# NEXUS SDK — 0.2.0 source preview

Three independently installable ESM packages expose selected existing NEXUS core algorithms. No runtime dependencies, provider credentials, application server, database, or account data are required. The NEXUS web app continues to use the original modules; the SDK entry points share the same implementations.

| Package | Scope |
| --- | --- |
| [@nexus-ai1/intelligence](intelligence) | Local intent and request planning |
| [@nexus-ai1/research](research) | Source sanitation, canonicalization, rank fusion, excerpt boundaries |
| [@nexus-ai1/router](router) | Free catalog parsing, eligibility, model ranking |

## What's new in 0.2.0

- Intelligence: `planRequest` returns a typed, privacy-conscious plan with opt-in external lookup and cache eligibility, route and reason codes.
- Research: `prepareEvidence` creates a bounded deduplicated, ranked and fingerprinted citation bundle; `reviewEvidenceAnswer` reports recognized claim statuses and review signals.
- Router: `planFreeRoute` validates the catalog and recommends an ordered free-only route with capacity, blocked-ID and feature checks plus rejection diagnostics.

Existing 0.1.0 exports are retained. All three packages stay MIT-licensed, ESM-only and offline with no runtime dependencies. These APIs are advisory: they neither call models/search providers nor enforce authorization, billing or data protection.

This source version is a release candidate for review; npm installation instructions below intentionally pin the previously published preview until 0.2.0 is independently published and verified.

## Developer quickstart

[Run the combined offline examples](examples/README.md). They are also executed by SDK CI using locally packed archives; this does not inflate public registry download metrics.

## Build and test

From the repository root with Node.js 22:

```sh
npm ci
npm run build:sdk
npm run test:sdk
```

The test script builds packages, packs each into an archive using its actual version metadata, installs them together into an isolated temporary consumer offline, and checks backwards-compatible runtime imports, 0.2.0 behavior, both quickstarts and strict TypeScript declarations.

## Install published 0.1.0 from npm

```sh
npm install @nexus-ai1/intelligence@0.1.0 @nexus-ai1/research@0.1.0 @nexus-ai1/router@0.1.0
```

Registry pages: [Intelligence](https://www.npmjs.com/package/@nexus-ai1/intelligence), [Research](https://www.npmjs.com/package/@nexus-ai1/research), [Router](https://www.npmjs.com/package/@nexus-ai1/router). See the package READMEs for API examples.

## Install from source

From the NEXUS checkout after building:

```sh
cd packages/intelligence
npm pack
```

Then from your own project run `npm install /absolute/path/to/nexus/packages/intelligence/nexus-ai1-intelligence-0.2.0.tgz`. Repeat for research and router if needed. Each package README includes an example.

The initial SDK is a limited local API, not the full NEXUS research, inference or authorization service. No live provider or account safety guarantees are included. Original SDK code is MIT-licensed.

## Download verified build archives

The [NEXUS SDK CI workflow](https://github.com/yigit32111/nexus/actions/workflows/sdk-ci.yml) tests the packages and uploads the three npm tarballs as a workflow artifact together with a file manifest and SHA-256 checksums. Select a successful run on main, then download the nexus-sdk-packages artifact (GitHub may require sign-in; artifacts expire after 30 days).

Alternatively, run `npm run test:sdk` and `npm run pack:sdk` locally. Archives are generated in sdk-artifacts. Inspect the manifest and install a downloaded archive into a consumer project with `npm install /path/to/archive.tgz`.

## npm registry publication status

On December 13, 2026, the maintainer reported successful npm publish commands for all three version 0.1.0 packages and public access settings. The maintainer confirmed a registry download for Intelligence and version lookup for Router; a separate Research download has not yet been confirmed. SDK CI successfully builds and installs all three packed archives in an isolated consumer. Independent remote registry verification was unavailable in the review environment.

Future releases must follow the official [npm publishing guide](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/) and [trusted publishing guide](https://docs.npmjs.com/trusted-publishers/). Never share account credentials or place them in this repository. No automatic registry publication is enabled.
