import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {releaseConfiguration,RELEASE_ACCEPTANCE} from "../lib/core/release-configuration.ts";
const find=(env,id)=>releaseConfiguration(env).find(r=>r.id===id).state;
test("release states separate configuration, scope and unavailable dependencies",()=>{
 assert.ok(releaseConfiguration({}).every(r=>r.state==="disabled"));
 assert.equal(find({NEXUS_DURABLE_MEMORY_ENABLED:"true"},"memory"),"limited");
 assert.equal(find({NEXUS_DURABLE_MEMORY_ENABLED:"true",NEXUS_DURABLE_MEMORY_ALL_USERS:"true"},"memory"),"enabled");
 assert.equal(find({NEXUS_DURABLE_KNOWLEDGE_ENABLED:"true"},"knowledge"),"incomplete");
 assert.equal(find({NEXUS_DISTRIBUTED_RATE_ENABLED:"true"},"rate"),"incomplete");
 const env={NEXUS_DISTRIBUTED_HEALTH_ENABLED:"true",NEXUS_DISTRIBUTED_CACHE_ENABLED:"true",NEXUS_RENDER_CACHE_REDIS_URL:"redis://red-abcdefghijklmnopqrst:6379",NEXUS_RENDER_CACHE_ENCRYPTION_KEY:"f".repeat(64)};
 assert.equal(find(env,"response"),"limited");
 assert.equal(find(env,"health"),"enabled");
 assert.equal(find({...env,NEXUS_RENDER_CACHE_ENCRYPTION_KEY:"bad"},"health"),"incomplete");
 assert.ok(!JSON.stringify(releaseConfiguration(env)).includes(env.NEXUS_RENDER_CACHE_ENCRYPTION_KEY));
 assert.ok(!JSON.stringify(releaseConfiguration(env)).includes(env.NEXUS_RENDER_CACHE_REDIS_URL));
 assert.ok(RELEASE_ACCEPTANCE.length>=5);
});
test("release panel is owner-only and does not claim stable acceptance",()=>{
 const page=readFileSync(new URL("../app/admin/page.tsx",import.meta.url),"utf8");
 const panel=readFileSync(new URL("../components/ReleaseReadiness.tsx",import.meta.url),"utf8");
 assert.ok(page.includes("isCoreOwnerId(admin.id)&&<ReleaseReadiness/>"));
 assert.ok(!panel.includes('"use client"'));
 assert.match(panel,/Stable onayı değildir/);
});
