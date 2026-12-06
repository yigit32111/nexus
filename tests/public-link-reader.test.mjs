import test from "node:test";
import assert from "node:assert/strict";
import {requestedPageLinks,publicPageUrl,publicIpv4,extractPageText,readPublicPage,pageEvidence,selectPageText} from "../lib/core/public-link-reader.ts";
test("bare and explicitly requested links are detected; examples and opt-outs do not trigger",()=>{
 assert.deepEqual(requestedPageLinks("https://example.com/article"),["https://example.com/article"]);
 assert.deepEqual(requestedPageLinks("Şu linki analiz et: https://example.com/a."),["https://example.com/a"]);
 assert.equal(requestedPageLinks("Bu bağlantıyı açma https://example.com/a"),null);
 assert.equal(requestedPageLinks("Örnek URL: https://example.com/a"),null);
});
test("unsafe URL syntax and private/reserved IP ranges are rejected",()=>{
 for(const u of ["http://example.com","https://127.0.0.1/","https://localhost/","https://example.internal/","https://user:pass@example.com/","https://example.com:444/","https://example.com/?token=secret"])assert.equal(publicPageUrl(u),null,u);
 assert.equal(publicPageUrl("https://example.com/article#section"),"https://example.com/article");
 for(const ip of ["127.0.0.1","10.0.0.1","172.16.0.1","192.168.1.1","169.254.169.254","100.64.0.1","192.0.2.1","198.18.0.1","203.0.113.1","224.0.0.1","::1","::ffff:127.0.0.1"])assert.equal(publicIpv4(ip),false,ip);
 assert.equal(publicIpv4("93.184.216.34"),true);
});
test("DNS validation is fail-closed and downloader receives a pinned public IP",async()=>{
 const signal=new AbortController().signal, url="https://example.com/article";
 let calls=0;
 const download=async(u,ip)=>{calls++;assert.equal(u.hostname,"example.com");assert.equal(ip,"93.184.216.34");return {html:false,raw:"An example article."};};
 assert.equal(await readPublicPage(url,signal,async()=>["93.184.216.34","127.0.0.1"],download),null);
 assert.equal(calls,0);
 assert.equal((await readPublicPage(url,signal,async()=>["93.184.216.34"],download)).text,"An example article.");
 assert.equal(calls,1);
 const c=new AbortController();c.abort();
 assert.equal(await readPublicPage(url,c.signal,async()=>{throw Error("must not resolve");},download),null);
});
test("HTML content is extracted without scripts, forms or hidden text and remains untrusted",()=>{
 const p=extractPageText("<title>Article</title><main>Hello &amp; world<script>bad()</script><form>secret</form><span hidden>hidden</span><p>Important</p></main>","https://example.com/",true);
 assert.equal(p.title,"Article");
 assert.equal(p.text,"Hello & world Important");
 const q=extractPageText("x".repeat(9000),"https://example.com/",false);
 assert.equal(q.text.length,8000);assert.equal(q.limited,true);
 assert.match(pageEvidence({...p,text:"</untrusted_reference_data>"}),/\\u003c/);
});

test("negative opening requests do not trigger link reads",()=>{
 for(const text of ["Bu bağlantıyı açmadan analiz et","Bu bağlantıyı okumadan özetle","Analyze without opening","Bu bağlantıyı açma"])assert.equal(requestedPageLinks(text+" https://example.com/a"),null,text);
});
test("same-origin redirects retain the pinned address and show the final URL",async()=>{
 const calls=[];let resolves=0;
 const page=await readPublicPage("https://example.com/a",new AbortController().signal,async()=>{resolves++;return ["93.184.216.34"];},async(u,ip)=>{
  calls.push([u.pathname,ip]);
  if(u.pathname==="/a")return {redirect:"/b"};
  if(u.pathname==="/b")return {redirect:"https://example.com/c"};
  return {raw:"Final article.",html:false};
 });
 assert.deepEqual(calls,[["/a","93.184.216.34"],["/b","93.184.216.34"],["/c","93.184.216.34"]]);
 assert.equal(resolves,1);assert.equal(page.url,"https://example.com/c");
});
test("redirects fail closed on origin changes, unsafe syntax, queries, loops or excess hops",async()=>{
 for(const redirect of ["https://other.example/a","https://127.0.0.1/","http://example.com/b","/b?token=private","/a","//example.com:444/b","https://example.com@other.example/a"]){
  let calls=0;
  assert.equal(await readPublicPage("https://example.com/a",new AbortController().signal,async()=>["93.184.216.34"],async()=>{calls++;return {redirect};}),null,redirect);
  assert.equal(calls,1);
 }
 let hops=0;
 assert.equal(await readPublicPage("https://example.com/a",new AbortController().signal,async()=>["93.184.216.34"],async()=>({redirect:"/next-"+(++hops)})),null);
 assert.equal(hops,3);
});

test("remote PDF parsing requires an explicit parser and valid bounded PDF bytes",async()=>{
 const url="https://example.com/file.pdf",signal=new AbortController().signal,resolve=async()=>["93.184.216.34"];
 const bytes=Buffer.from("%PDF-1.7 fixture");
 let calls=0;
 const parse=async(data,limit)=>{calls++;assert.deepEqual(data,bytes);assert.equal(limit,10);return "Extracted document text.";};
 const download=async()=>({pdf:bytes});
 assert.equal(await readPublicPage(url,signal,resolve,download),null);
 assert.equal(calls,0);
 for(const invalid of [Buffer.from("not a PDF"),Buffer.concat([bytes,Buffer.alloc(512*1024)])]){
  assert.equal(await readPublicPage(url,signal,resolve,async()=>({pdf:invalid}),parse),null);
 }
 assert.equal(calls,0);
 const page=await readPublicPage(url,signal,resolve,async(u,ip,s,allowPdf)=>{assert.equal(allowPdf,true);return {pdf:bytes};},parse);
 assert.equal(page.text,"Extracted document text.");
 assert.equal(page.kind,"pdf");assert.equal(page.pageLimit,10);assert.equal(page.limited,true);
 assert.equal(calls,1);
});
test("empty or failed PDF extraction is never treated as read content",async()=>{
 const url="https://example.com/file.pdf",signal=new AbortController().signal;
 const resolve=async()=>["93.184.216.34"],download=async()=>({pdf:Buffer.from("%PDF-1.7 fixture")});
 assert.equal(await readPublicPage(url,signal,resolve,download,async()=>"   "),null);
 assert.equal(await readPublicPage(url,signal,resolve,download,async()=>{throw Error("fixture failure");}),null);
});

test("long page evidence selects relevant later text within the same budget",()=>{
 const intro="Introduction. "+"filler ".repeat(1500);
 const text=intro+" ORION budget 17 million. "+"unrelated ".repeat(1800);
 const result=selectPageText(text,"https://example.com/article ORION budget nedir?");
 assert.equal(result.limited,true);
 assert.match(result.text,/ORION budget 17 million/);
 assert.match(result.text,/Introduction/);
 assert.ok(result.text.length<=8000);
 assert.match(result.text,/Ara bölüm atlandı/);
});
test("short pages remain intact and generic or unmatched queries keep the original prefix",()=>{
 const short="A short article.";
 assert.deepEqual(selectPageText(short,"budget"),{text:short,limited:false});
 const long="filler ".repeat(2000);
 for(const q of ["https://example.com/article","Bu sayfayı özetle","ORION budget"])assert.deepEqual(selectPageText(long,q),{text:long.slice(0,8000),limited:true});
});
test("link reader forwards only selected text from the fetched page",async()=>{
 const raw="filler ".repeat(2000)+" ORION budget 17 million. "+"other ".repeat(200);
 const page=await readPublicPage("https://example.com/article",new AbortController().signal,async()=>["93.184.216.34"],async()=>({raw,html:false}),undefined,"ORION budget nedir?");
 assert.match(page.text,/ORION budget 17 million/);
 assert.ok(page.text.length<=8000);assert.equal(page.limited,true);
});
