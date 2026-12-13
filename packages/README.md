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

## Download verified build archives

The [NEXUS SDK CI workflow](https://github.com/yigit32111/nexus/actions/workflows/sdk-ci.yml) tests the packages and uploads the three npm tarballs as a workflow artifact together with a file manifest and SHA-256 checksums. Select a successful run on main, then download the nexus-sdk-packages artifact (GitHub may require sign-in; artifacts expire after 30 days).

Alternatively, run `npm run test:sdk` and `npm run pack:sdk` locally. Archives are generated in .sdk-artifacts. Inspect the manifest and install a downloaded archive into a consumer project with `npm install /path/to/archive.tgz`.

## npm registry publication status

The npm namespace @nexus-ai is proposed. Ownership and publication permission must be verified by an authorized account holder before registry publication. Review the official [npm publishing guide](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/) and [trusted publishing guide](https://docs.npmjs.com/trusted-publishers/). An authorized maintainer should verify the final artifacts, complete required account security and approval steps, and confirm registry metadata before announcing availability. Never put credentials in this repository or share them in chat. No automatic registry publication is enabled.
