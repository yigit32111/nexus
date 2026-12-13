# NEXUS SDK — 0.1.0 preview

Three independently installable ESM packages expose selected existing NEXUS core algorithms. No runtime dependencies, provider credentials, application server, database, or account data are required. The NEXUS web app continues to use the original modules; the SDK entry points share the same implementations.

| Package | Scope |
| --- | --- |
| [@nexus-ai/intelligence](intelligence) | Local intent and request planning |
| [@nexus-ai/research](research) | Source sanitation, canonicalization, rank fusion, excerpt boundaries |
| [@nexus-ai/router](router) | Free catalog parsing, eligibility, model ranking |

## Build and test

From the repository root with Node.js 22:

```sh
npm ci
npm run build:sdk
npm run test:sdk
```

The test script builds packages, packs each into an archive, installs them together into an isolated temporary consumer offline, and checks runtime imports and TypeScript declarations.

## Install into your own project

From the NEXUS checkout after building:

```sh
cd packages/intelligence
npm pack
```

Then from your own project run `npm install /absolute/path/to/nexus/packages/intelligence/nexus-ai-intelligence-0.1.0.tgz`. Repeat for research and router if needed. Each package README includes an example.

Registry names are proposed and have not been reserved or published to npm. The initial SDK is a limited local API, not the full NEXUS research, inference or authorization service. No live provider or account safety guarantees are included. Original SDK code is MIT-licensed.
