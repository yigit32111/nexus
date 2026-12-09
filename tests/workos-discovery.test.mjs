import test from "node:test";
import assert from "node:assert/strict";
import {workosDiscovery} from "../lib/core/workos-discovery.ts";
const env={NEXUS_DEVELOPER_MCP_ENABLED:"true",NEXUS_DEV_OAUTH_MODE:"workos",NEXUS_DEV_WORKOS_DOMAIN:"fixture.authkit.app",NEXUS_DEV_WORKOS_SUBJECT:"user_01FIXTURE0000000000000000"};
const issuer="https://fixture.authkit.app";
const metadata={issuer,authorization_endpoint:issuer+"/oauth2/authorize",token_endpoint:issuer+"/oauth2/token",code_challenge_methods_supported:["S256"],client_id_metadata_document_supported:true,authorization_response_iss_parameter_supported:true,jwks_uri:issuer+"/oauth2/jwks",registration_endpoint:issuer+"/oauth2/register"};
test("discovery forwards the actual provider capability and does not invent CIMD",async()=>{
 const fetcher=async(url,init)=>{assert.equal(url,issuer+"/.well-known/oauth-authorization-server");assert.equal(init.redirect,"error");assert.equal(init.headers.Authorization,undefined);return Response.json(metadata);};
 assert.deepEqual(await workosDiscovery(env,fetcher),{status:200,metadata});
 const absent={...metadata};delete absent.client_id_metadata_document_supported;
 const result=await workosDiscovery(env,async()=>Response.json(absent));
 assert.equal(result.status,200);assert.equal("client_id_metadata_document_supported" in result.metadata,false);
 assert.equal((await workosDiscovery(env,async()=>Response.json({...metadata,client_id_metadata_document_supported:false}))).metadata.client_id_metadata_document_supported,false);
});
test("discovery fails closed on wrong issuer or missing PKCE; strips foreign optional URLs",async()=>{
 assert.equal((await workosDiscovery({},async()=>{throw Error("must not call");})).status,404);
 for(const bad of [{issuer:"https://evil.example"},{token_endpoint:"https://evil.example/token"},{code_challenge_methods_supported:["plain"]}]){
  assert.equal((await workosDiscovery(env,async()=>Response.json({...metadata,...bad}))).status,502);
 }
 assert.equal((await workosDiscovery(env,async()=>Response.json({...metadata,jwks_uri:"https://evil.example/jwks"}))).metadata.jwks_uri,undefined);
 assert.equal((await workosDiscovery(env,async()=>new Response("x".repeat(40000),{headers:{"Content-Type":"application/json"}}))).status,502);
 assert.equal((await workosDiscovery(env,async()=>{throw Error("network");})).status,502);
});
