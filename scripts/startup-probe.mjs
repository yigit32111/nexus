// A cache outage already degrades to the ordinary provider path. Don't put
// the optional Redis round trip between Render's start command and HTTP bind.
import {isMainThread} from "node:worker_threads";

if (isMainThread && !process.env.NEXUS_RENDER_CACHE_REDIS_URL) {
  console.log('NEXUS cache readiness {"status":"skipped","checks":[]}');
} else if (isMainThread) {
  void import("./cache-readiness.mjs")
    .then(({reportReadiness}) => reportReadiness())
    .catch(() => console.log('NEXUS cache readiness {"status":"unavailable","checks":[]}'));
}
