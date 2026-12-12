import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const worker=readFileSync(new URL("../public/nexus-offline.js",import.meta.url),"utf8");
test("offline fallback handles only direct same-origin document GETs",()=>{
 for(const guard of ['request.method !== "GET"','request.mode !== "navigate"','request.destination !== "document"','url.origin !== self.location.origin','!entryPoints.has(url.pathname)','url.search'])assert.ok(worker.includes(guard));
 assert.match(worker,/fetch\(request\)\.catch/);
 assert.match(worker,/status:503/);
});
test("fallback never writes conversations or returns active scripts",()=>{
 assert.doesNotMatch(worker,/caches\.|localStorage|indexedDB|<script|client[s]?\.claim|skipWaiting/);
 assert.match(worker,/default-src 'none'/);
 assert.match(worker,/private, no-store/);
});
