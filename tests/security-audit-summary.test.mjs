import test from "node:test";
import assert from "node:assert/strict";
import {summarizeAudit} from "../scripts/security-audit-summary.mjs";
const sample={metadata:{vulnerabilities:{info:0,low:0,moderate:0,high:0,critical:1,total:1}},vulnerabilities:{"fixture":{severity:"critical",isDirect:true,via:[{url:"https://github.com/advisories/GHSA-abcd-efgh-ijkl",title:"PRIVATE_SENTINEL"},{url:"https://example.invalid/secret"}],fixAvailable:{name:"fixture",version:"1.2.3",isSemVerMajor:false}}}};
test("npm audit summary exposes safe public advisory metadata only",()=>{
 const summary=summarizeAudit(sample,"runtime");
 assert.deepEqual(summary.packages,[{name:"fixture",severity:"critical",direct:true,fixAvailable:true,suggestedVersion:"1.2.3",advisories:["GHSA-ABCD-EFGH-IJKL"]}]);
 assert.doesNotMatch(JSON.stringify(summary),/PRIVATE_SENTINEL|example.invalid|isSemVerMajor/);
});
test("npm audit summary fails closed for missing or inconsistent results",()=>{
 for(const value of [null,{}, {...sample,error:{}},{...sample,vulnerabilities:{}},{...sample,vulnerabilities:{"bad\nname":sample.vulnerabilities.fixture}}])assert.throws(()=>summarizeAudit(value,"all"));
 assert.throws(()=>summarizeAudit(sample,"unknown"));
});
