import type { NextConfig } from "next";
import {contentSecurityPolicy} from "./lib/core/content-security-policy";
import {pythonSandboxPolicy} from "./lib/workspace/python-sandbox";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["pdfmake", "pdf-parse"],
  async headers() {
    const csp = contentSecurityPolicy(process.env.NODE_ENV === "development");

    const headers = [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "Content-Security-Policy", value: csp },
        ],
      },
      {source:"/api/python-sandbox",headers:[{key:"X-Frame-Options",value:"SAMEORIGIN"},{key:"Content-Security-Policy",value:pythonSandboxPolicy()},{key:"Referrer-Policy",value:"no-referrer"},{key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"}]},
      {
        source: "/nexus-code-worker.js",
        headers: [{
          key: "Content-Security-Policy",
          value: "default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'none'; worker-src 'none'",
        }],
      },
    ];
    const buildCommit = process.env.RENDER_GIT_COMMIT;
    if (buildCommit && /^[0-9a-f]{40}$/.test(buildCommit)) {
      headers.push({
        source: "/manifest.webmanifest",
        headers: [{ key: "X-Nexus-Build-Commit", value: buildCommit }],
      });
    }
    return headers;
  },
};

export default nextConfig;
