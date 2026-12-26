import {mkdtemp,copyFile,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {resolve,basename} from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const npm=process.env.npm_execpath;
if(!npm)throw new Error("Run via npm run test:sdk");
function run(args,cwd){const result=spawnSync(process.execPath,args,{cwd,stdio:"inherit"});if(result.error||result.status!==0)throw result.error??new Error("SDK command failed");}
const consumer=await mkdtemp(resolve(tmpdir(),"nexus-sdk-"));
try{
  const archives=[];
  for(const name of ["intelligence","research","router"]){
    const dir=resolve(root,"packages",name);
    const meta=JSON.parse(await readFile(resolve(dir,"package.json"),"utf8"));
    const packed=spawnSync(process.execPath,[npm,"pack","--json","--ignore-scripts","--pack-destination",consumer],{cwd:dir,encoding:"utf8"});
    if(packed.error||packed.status!==0)throw packed.error??new Error("SDK pack failed: "+packed.stderr);
    const [archive]=JSON.parse(packed.stdout);
    if(archive.name!==meta.name||archive.version!==meta.version||basename(archive.filename)!==archive.filename||!archive.filename.endsWith(".tgz"))throw new Error("Unexpected SDK archive");
    archives.push(resolve(consumer,archive.filename));
  }
  await writeFile(resolve(consumer,"package.json"),JSON.stringify({name:"nexus-sdk-consumer",private:true,type:"module"}));
  run([npm,"install","--offline","--ignore-scripts","--no-audit","--no-fund",...archives],consumer);
  await copyFile(resolve(root,"packages/sdk.test.mjs"),resolve(consumer,"sdk.test.mjs"));
  await copyFile(resolve(root,"packages/sdk-consumer.ts.txt"),resolve(consumer,"consumer.ts"));
  await copyFile(resolve(root,"packages/examples/quickstart.mjs"),resolve(consumer,"quickstart.mjs"));
  await copyFile(resolve(root,"packages/examples/quickstart-v02.mjs"),resolve(consumer,"quickstart-v02.mjs"));
  run(["--test","sdk.test.mjs"],consumer);
  run(["quickstart.mjs"],consumer);
  run(["quickstart-v02.mjs"],consumer);
  run([resolve(root,"node_modules/typescript/bin/tsc"),"--strict","--noEmit","--target","ES2022","--module","NodeNext","--moduleResolution","NodeNext","--lib","ES2022,DOM,DOM.Iterable","consumer.ts"],consumer);
}finally{await rm(consumer,{recursive:true,force:true});}
