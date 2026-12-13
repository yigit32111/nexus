import {build} from "esbuild";
import {rm,mkdir} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const tsc=resolve(root,"node_modules/typescript/bin/tsc");
for(const name of ["intelligence","research","router"]){
  const dir=resolve(root,"packages",name);
  const entry=resolve(dir,"src/index.ts");
  const dist=resolve(dir,"dist");
  await rm(dist,{recursive:true,force:true});
  await mkdir(dist,{recursive:true});
  const result=await build({absWorkingDir:root,entryPoints:[entry],bundle:true,format:"esm",platform:"neutral",target:"es2022",outfile:resolve(dist,"index.js"),metafile:true,legalComments:"inline"});
  for(const output of Object.values(result.metafile.outputs)){
    if(output.imports.some(item=>item.external))throw new Error("Unexpected external SDK runtime dependency: "+name);
  }
  const types=spawnSync(process.execPath,[tsc,"--declaration","--emitDeclarationOnly","--allowImportingTsExtensions","--module","ESNext","--moduleResolution","Bundler","--target","ES2022","--lib","ES2022,DOM,DOM.Iterable","--skipLibCheck","--strict","--rootDir",root,"--outDir",resolve(dist,"types"),entry],{cwd:root,stdio:"inherit"});
  if(types.error||types.status!==0)throw types.error??new Error("Declaration build failed: "+name);
  console.log("Built @nexus-ai1/"+name);
}
