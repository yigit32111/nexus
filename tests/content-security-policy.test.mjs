import test from "node:test";
import assert from "node:assert/strict";
import {contentSecurityPolicy,landingSecurityHeaders,isPrivateNonceDocument,isSharedNonceDocument,nonceDocumentPrivacy} from "../lib/core/content-security-policy.ts";
test("landing CSP uses a fresh random nonce and does not trust incoming policy",()=>{
 const input=new Headers({"x-nonce":"untrusted","content-security-policy":"script-src 'unsafe-inline'","cookie":"fixture"});
 const a=landingSecurityHeaders(input,false),b=landingSecurityHeaders(input,false);
 const nonce=a.headers.get("x-nonce");
 assert.match(nonce,/^[A-Za-z0-9+/]{22}==$/);
 assert.notEqual(nonce,b.headers.get("x-nonce"));
 assert.equal(a.headers.get("content-security-policy"),a.policy);
 assert.equal(a.headers.get("cookie"),"fixture");
 const script=a.policy.split("; ").find(v=>v.startsWith("script-src "));
 assert.equal(script,"script-src 'self' 'nonce-"+nonce+"'");
 assert.match(a.policy,/object-src 'none'/);
 assert.match(a.policy,/frame-ancestors 'none'/);
 assert.equal(input.get("x-nonce"),"untrusted");
});
test("existing CSP baseline and development-only eval remain explicit",()=>{
 assert.match(contentSecurityPolicy(false),/script-src 'self' 'unsafe-inline';/);
 assert.doesNotMatch(contentSecurityPolicy(false),/unsafe-eval/);
 assert.match(landingSecurityHeaders(new Headers(),true).policy,/unsafe-eval/);
 assert.throws(()=>contentSecurityPolicy(false,"invalid; script-src *"));
});

test("private nonce documents are explicitly scoped and exclude APIs and interactive workspace",()=>{
 for(const path of ["/","/admin","/admin/support","/admin/floorplan","/dashboard","/studio/images"])assert.equal(isPrivateNonceDocument(path),true,path);
 for(const path of ["/workspace","/admin-other","/api/admin","/api/admin/support","/share/test","/login","/studio/images-extra","/admin/unknown"])assert.equal(isPrivateNonceDocument(path),false,path);
});

test("shared document CSP is scoped to the share page, including invalid identifier rendering",()=>{
 for(const path of ["/share/"+"a".repeat(32),"/share/"+"b".repeat(14),"/share/not-a-share"])assert.equal(isSharedNonceDocument(path),true,path);
 for(const path of ["/share","/share/","/share/id/extra","/api/share","/shared/id","/workspace"])assert.equal(isSharedNonceDocument(path),false,path);
});

test("rendered public landing stays indexable while private and auth documents remain protected",()=>{
 for(const target of ["/welcome","/plans","/help"])assert.deepEqual(nonceDocumentPrivacy(target),{noIndex:false,noReferrer:false},target);
 for(const target of ["/","/login","/reset-password","/admin","/admin/support","/admin/floorplan","/dashboard","/studio/images"])assert.deepEqual(nonceDocumentPrivacy(target),{noIndex:true,noReferrer:false},target);
 assert.deepEqual(nonceDocumentPrivacy("/share/not-a-share"),{noIndex:true,noReferrer:true});
});
