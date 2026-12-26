import {tmpdir} from "node:os";
import {join} from "node:path";
import JSZip from "jszip";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
const root=new URL("../",import.meta.url);
const zip=new JSZip();
for(const path of ["SKILL.md","scripts/review.mjs","references/remote-mcp.md"]){
 zip.file(path,await readFile(new URL("marketplace/nexus-research/"+path,root)));
}
zip.file("scripts/research.mjs",await readFile(new URL("packages/research/dist/index.js",root)));
const data=await zip.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
assert.ok(data.length<=50000000);
const unpacked=await JSZip.loadAsync(data,{checkCRC32:true});
assert.match(await unpacked.file("SKILL.md").async("string"),/^---\nname: nexus-research\ndescription: .+\n---/);
const dir=await mkdtemp(join(tmpdir(),"nexus-review-"));
try{
 for(const file of ["review.mjs","research.mjs"]){
  await writeFile(join(dir,file),await unpacked.file("scripts/"+file).async("nodebuffer"));
 }
 const run=(sources,...flags)=>spawnSync(process.execPath,["review.mjs",...flags],{
  cwd:dir,input:JSON.stringify({answer:"Price is 4 USD [web 1]",sources}),encoding:"utf8"
 });
 const source={url:"https://example.org",title:"Price",excerpt:"Price is 4 USD"};
 assert.equal(JSON.parse(run([source]).stdout)[0].status,"SUPPORTED");
 const manifest=JSON.parse(run([source],"--evidence").stdout);
 assert.equal(manifest.claims[0].status,"SUPPORTED");
 assert.match(manifest.sources[0].sourceId,/^[a-f0-9]{64}$/);
 assert.equal(manifest.sources[0].retrievedAt,null);
 assert.notEqual(run([source,source]).status,0);
}finally{await rm(dir,{recursive:true,force:true});}
await writeFile(process.argv[2]??"nexus-research.zip",data);
console.log("Verified ZIP bytes",data.length);
