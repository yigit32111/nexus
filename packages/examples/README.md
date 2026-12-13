# NEXUS SDK quickstart

Run an offline example combining all three MIT-licensed packages in a separate Node.js 22 project.

```sh
mkdir nexus-sdk-demo
cd nexus-sdk-demo
npm init -y
npm install @nexus-ai1/intelligence@0.1.0 @nexus-ai1/research@0.1.0 @nexus-ai1/router@0.1.0
```

Copy [quickstart.mjs](quickstart.mjs) into that directory and run `node quickstart.mjs`.

The example demonstrates a no-web preference, duplicate source URL consolidation, and free-model selection from a fictional catalog. It asserts all three outcomes before printing JSON. No inference, HTTP request, credentials or actual model availability is involved.

Use cases: request planning in chat apps, evidence processing for search interfaces, and preliminary model filtering in AI gateways. Your application must independently enforce authorization, privacy, URL fetch safety, current pricing and provider quotas.

[SDK documentation](../README.md) · [Report an SDK issue](https://github.com/yigit32111/nexus/issues/new)
