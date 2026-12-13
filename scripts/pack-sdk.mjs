import {mkdir,rm,readFile,writeFile} from "node:fs/promises";
import {resolve,basename} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const dest=resolve(root,".sdk-artifacts");
const npm=process.env.npm_execpath;
if(!npm)throw new Error("Run via npm run pack:sdk");
await rm(dest,{recursive:true,force:true});
await mkdir(dest,{recursive:true});
const manifest=[];
for(const name of ["intelligence","research","router"]){
  const dir=resolve(root,"packages",name);
  const meta=JSON.parse(await readFile(resolve(dir,"package.json"),"utf8"));
  if(meta.name!=="@nexus-ai/"+name)throw new Error("Unexpected package name");
  const packed=spawnSync(process.execPath,[npm,"pack","--json","--ignore-scripts","--pack-destination",dest],{cwd:dir,encoding:"utf8"});
  if(packed.error||packed.status!==0)throw packed.error??new Error("npm pack failed: "+name);
  const [result]=JSON.parse(packed.stdout);
  if(result.name!==meta.name||result.version!==meta.version||basename(result.filename)!==result.filename||!result.filename.endsWith(".tgz"))throw new Error("Unexpected archive metadata");
  const paths=result.files.map(file=>file.path);
  const allowed=path=>path==="package.json"||path==="LICENSE"||path==="README.md"||/^dist\/(?:index\.js|types\/[\w./-]+\.d\.ts)$/.test(path);
  if(!paths.every(allowed)||!["package.json","LICENSE","README.md","dist/index.js","dist/types/packages/"+name+"/src/index.d.ts"].every(path=>paths.includes(path)))throw new Error("Archive contents do not match the SDK allowlist: "+name);
  const bytes=await readFile(resolve(dest,result.filename));
  const sha256=createHash("sha256").update(bytes).digest("hex");
  manifest.push({name:meta.name,version:meta.version,file:result.filename,sha256,size:bytes.length,files:paths});
}
await writeFile(resolve(dest,"manifest.json"),JSON.stringify(manifest,null,2)+"\n");
await writeFile(resolve(dest,"SHA256SUMS"),manifest.map(x=>x.sha256+"  "+x.file).join("\n")+"\n");
console.log("Prepared "+manifest.length+" SDK archives with SHA-256 checksums.");
