import test from "node:test";
import assert from "node:assert/strict";
import {developerAuthConfig,validIntrospection,verifyDeveloperBearer,DEVELOPER_RESOURCE,DEVELOPER_SCOPE} from "../lib/core/developer-auth.ts";
const env={NEXUS_DEVELOPER_MCP_ENABLED:"true",NEXUS_DEV_OAUTH_ISSUER:"https://auth.example.com",NEXUS_DEV_OAUTH_INTROSPECTION_URL:"https://auth.example.com/introspect",NEXUS_DEV_OAUTH_INTROSPECTION_ID:"resource-server",NEXUS_DEV_OAUTH_INTROSPECTION_SECRET:"fixture-secret",NEXUS_DEV_OAUTH_CLIENT_ID:"fixture-client",NEXUS_DEV_OAUTH_SUBJECT:"fixture-owner"};
const cfg=developerAuthConfig(env);
const now=Math.floor(Date.now()/1000);
const claims={active:true,iss:cfg.issuer,sub:cfg.subject,client_id:cfg.clientId,aud:DEVELOPER_RESOURCE,scope:DEVELOPER_SCOPE,exp:now+300,token_type:"Bearer"};
test("disabled or incomplete OAuth config fails closed",()=>{
 assert.equal(developerAuthConfig({}),null);
 assert.equal(developerAuthConfig({...env,NEXUS_DEV_OAUTH_INTROSPECTION_SECRET:""}),null);
 assert.equal(developerAuthConfig({...env,NEXUS_DEV_OAUTH_INTROSPECTION_URL:"https://another.example.com/introspect"}),null);
 assert.equal(developerAuthConfig({...env,NEXUS_DEV_OAUTH_ISSUER:"http://auth.example.com"}),null);
 assert.ok(cfg);
});
test("strict token introspection: resource, issuer, pinned client and subject, scope, expiry",()=>{
 assert.equal(validIntrospection(claims,cfg,now),true);
 for(const bad of [{active:false},{iss:"https://other.example.com"},{sub:"other"},{client_id:"other"},{aud:"authenticated"},{aud:[DEVELOPER_RESOURCE,"https://another.example.com"]},{scope:"openid"},{exp:now},{exp:now+7200},{nbf:now+1},{token_type:"refresh_token"}]){
  assert.equal(validIntrospection({...claims,...bad},cfg,now),false,JSON.stringify(bad));
 }
});
test("only a validated bearer is sent to configured HTTPS introspection; errors fail closed",async()=>{
 const token="fixture-access-token-0123456789";
 let calls=0;
 const fetcher=async(url,init)=>{calls++;assert.equal(url,cfg.introspection);assert.equal(init.redirect,"error");assert.equal(init.body.get("token"),token);assert.equal(init.body.get("token_type_hint"),"access_token");return Response.json(claims);};
 const signal=new AbortController().signal;
 assert.equal(await verifyDeveloperBearer(null,cfg,signal,fetcher),false);assert.equal(calls,0);
 assert.equal(await verifyDeveloperBearer("Bearer "+token,cfg,signal,fetcher),true);assert.equal(calls,1);
 assert.equal(await verifyDeveloperBearer("Bearer "+token,cfg,signal,async()=>Response.json({active:false})),false);
 assert.equal(await verifyDeveloperBearer("Bearer "+token,cfg,signal,async()=>new Response("x".repeat(20000))),false);
 assert.equal(await verifyDeveloperBearer("Bearer "+token,cfg,signal,async()=>{throw Error("network");}),false);
});
