import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign} from "node:crypto";
import {developerAuthConfig,validIntrospection,validAuth0Claims,validWorkOSClaims,developerOAuthScope,WORKOS_CLIENT_ID,verifyDeveloperBearer,DEVELOPER_RESOURCE,DEVELOPER_SCOPE} from "../lib/core/developer-auth.ts";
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

const auth0Env={NEXUS_DEVELOPER_MCP_ENABLED:"true",NEXUS_DEV_OAUTH_MODE:"auth0",NEXUS_DEV_AUTH0_DOMAIN:"fixture.us.auth0.com",NEXUS_DEV_OAUTH_CLIENT_ID:"fixture-client",NEXUS_DEV_OAUTH_SUBJECT:"auth0|fixture-owner"};
const auth0=developerAuthConfig(auth0Env);
const jwtClaims={iss:auth0.issuer,sub:auth0.subject,azp:auth0.clientId,aud:DEVELOPER_RESOURCE,scope:DEVELOPER_SCOPE,iat:now,exp:now+900};
test("Auth0 requires an explicit user subject and pinned issuer and client",()=>{
 assert.equal(developerAuthConfig({...auth0Env,NEXUS_DEV_OAUTH_SUBJECT:""}),null);
 assert.equal(developerAuthConfig({...auth0Env,NEXUS_DEV_AUTH0_DOMAIN:"fixture.us.auth0.com/attacker"}),null);
 assert.equal(developerAuthConfig({...auth0Env,NEXUS_DEV_OAUTH_SUBJECT:"fixture@clients"}),null);
 assert.equal(developerAuthConfig({...auth0Env,NEXUS_DEVELOPER_MCP_ENABLED:"false"}),null);
 assert.equal(validAuth0Claims(jwtClaims,auth0,now),true);
 for(const bad of [{sub:"auth0|other"},{iss:"https://other.auth0.com/"},{azp:"other-client"},{client_id:"other-client"},{aud:"fixture-client"},{aud:[DEVELOPER_RESOURCE,"https://other-api"]},{scope:"openid"},{iat:now+600},{exp:now},{exp:now+7200},{gty:"client-credentials"},{nbf:now+600}]){
  assert.equal(validAuth0Claims({...jwtClaims,...bad},auth0,now),false,JSON.stringify(bad));
 }
 assert.equal(validAuth0Claims({...jwtClaims,azp:undefined,client_id:auth0.clientId},auth0,now),true);
});
test("Auth0 verifies a signed access token against only issuer-pinned JWKS",async()=>{
 const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
 const jwk={...publicKey.export({format:"jwk"}),kid:"fixture-key",alg:"RS256",use:"sig"};
 const encode=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
 function jwt(claims=jwtClaims,header={alg:"RS256",typ:"JWT",kid:"fixture-key"}){
  const message=encode(header)+"."+encode(claims);
  return message+"."+sign("RSA-SHA256",Buffer.from(message),privateKey).toString("base64url");
 }
 let calls=0;
 const fetcher=async(url,init)=>{calls++;assert.equal(url,auth0.issuer+".well-known/jwks.json");assert.equal(init.redirect,"error");assert.equal(init.headers.Authorization,undefined);return Response.json({keys:[jwk]});};
 const signal=new AbortController().signal;
 assert.equal(await verifyDeveloperBearer("Bearer "+jwt(),auth0,signal,fetcher),true);
 assert.equal(calls,1);
 for(const bad of [jwt({...jwtClaims,aud:"fixture-client"}),jwt({...jwtClaims,sub:"auth0|other"}),jwt(jwtClaims,{alg:"HS256",kid:"fixture-key"}),jwt(jwtClaims,{alg:"RS256",kid:"fixture-key",jku:"https://evil.example/jwks"}),jwt(jwtClaims,{alg:"RS256",kid:"fixture-key",crit:["b64"],b64:false})]){
  assert.equal(await verifyDeveloperBearer("Bearer "+bad,auth0,signal,fetcher),false);
 }
 assert.equal(calls,1);
 const parts=jwt().split(".");
 const sig=Buffer.from(parts[2],"base64url");sig[0]^=1;
 assert.equal(await verifyDeveloperBearer("Bearer "+parts[0]+"."+parts[1]+"."+sig.toString("base64url"),auth0,signal,fetcher),false);
 assert.equal(await verifyDeveloperBearer("Bearer "+jwt(),auth0,signal,async()=>Response.json({keys:[jwk,jwk]})),false);
 assert.equal(await verifyDeveloperBearer("Bearer "+jwt(),auth0,signal,async()=>new Response("x".repeat(70000))),false);
 assert.equal(await verifyDeveloperBearer("Bearer "+jwt(),auth0,signal,async()=>{throw Error("network");}),false);
});

const workosEnv={NEXUS_DEVELOPER_MCP_ENABLED:"true",NEXUS_DEV_OAUTH_MODE:"workos",NEXUS_DEV_WORKOS_DOMAIN:"fixture-tenant.authkit.app",NEXUS_DEV_WORKOS_SUBJECT:"user_01FIXTUREOWNER000000000000"};
const workos=developerAuthConfig(workosEnv);
const workosClaims={iss:workos.issuer,sub:workos.subject,client_id:WORKOS_CLIENT_ID,aud:DEVELOPER_RESOURCE,scope:"openid",sid:"consent_fixture",jti:"fixture-id",iat:now,exp:now+900};
test("WorkOS configuration pins managed issuer, owner, and stable ChatGPT CIMD identity",()=>{
 assert.equal(developerAuthConfig({...workosEnv,NEXUS_DEV_WORKOS_SUBJECT:""}),null);
 assert.equal(developerAuthConfig({...workosEnv,NEXUS_DEV_WORKOS_DOMAIN:"other.example.org"}),null);
 assert.equal(developerAuthConfig({...workosEnv,NEXUS_DEV_WORKOS_DOMAIN:"fixture.authkit.app.evil.com"}),null);
 assert.equal(developerAuthConfig({...workosEnv,NEXUS_DEVELOPER_MCP_ENABLED:"false"}),null);
 assert.equal(workos.clientId,WORKOS_CLIENT_ID);
 assert.equal(developerOAuthScope(workos),"openid");
 assert.equal(developerOAuthScope(auth0),DEVELOPER_SCOPE);
 assert.equal(validWorkOSClaims(workosClaims,workos,now),true);
 for(const bad of [{iss:workos.issuer+"/"},{sub:"user_other"},{client_id:"https://other.example/client.json"},{aud:"client_environment"},{aud:[DEVELOPER_RESOURCE,"https://other-api"]},{scope:"profile"},{sid:undefined},{jti:undefined},{act:{sub:"another-client"}},{sub_profile:"ai_agent"},{gty:"client_credentials"},{exp:now},{exp:now+7200},{nbf:now+60}]){
  assert.equal(validWorkOSClaims({...workosClaims,...bad},workos,now),false,JSON.stringify(bad));
 }
});
test("WorkOS verifies real RSA signatures using the pinned AuthKit Connect JWKS endpoint",async()=>{
 const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
 const jwk={...publicKey.export({format:"jwk"}),kid:"workos-key",alg:"RS256",use:"sig"};
 const encode=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
 const data=encode({alg:"RS256",kid:"workos-key",typ:"JWT"})+"."+encode(workosClaims);
 const jwt=data+"."+sign("RSA-SHA256",Buffer.from(data),privateKey).toString("base64url");
 let called=0;
 const fetcher=async(url,init)=>{called++;assert.equal(url,workos.issuer+"/oauth2/jwks");assert.equal(init.redirect,"error");assert.equal(init.headers.Authorization,undefined);return Response.json({keys:[jwk]});};
 const signal=new AbortController().signal;
 assert.equal(await verifyDeveloperBearer("Bearer "+jwt,workos,signal,fetcher),true);
 assert.equal(called,1);
 assert.equal(await verifyDeveloperBearer("Bearer "+jwt,auth0,signal,fetcher),false);
 assert.equal(called,1);
 const parts=jwt.split("."),signature=Buffer.from(parts[2],"base64url");signature[0]^=1;
 assert.equal(await verifyDeveloperBearer("Bearer "+parts[0]+"."+parts[1]+"."+signature.toString("base64url"),workos,signal,fetcher),false);
});
