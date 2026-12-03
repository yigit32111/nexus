import { build } from "esbuild";

await build({
  entryPoints: ["lib/workspace/code-lab-worker.ts"],
  outfile: "public/nexus-code-worker.js",
  bundle: true,
  platform: "browser",
  format: "esm",
  target: "es2020",
  minify: true,
  legalComments: "eof",
});
