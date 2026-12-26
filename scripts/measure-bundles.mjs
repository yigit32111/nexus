// Use built artifacts only. The root client-reference set is a proxy for the
// application page, not a measurement of browser transfer bytes.
import {readFileSync,readdirSync,statSync} from "node:fs";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
const chunks=".next/static/chunks";
const readFiles=folder=>readdirSync(folder).flatMap(file=>{
 const path=join(folder,file);
 return statSync(path).isDirectory()?readFiles(path):[path];
});
const files=readFiles(chunks);
function size(list){
 let raw=0,gzip=0;
 for(const path of list){
  const data=readFileSync(path);
  raw+=data.length;
  gzip+=gzipSync(data,{level:9}).length;
 }
 return {files:list.length,raw,gzip};
}
const source=readFileSync(".next/server/app/page_client-reference-manifest.js","utf8");
const referenced=files.filter(file=>file.endsWith(".js")&&source.includes(file.slice(".next/".length)));
if(referenced.length===0)throw Error("Root client references unavailable");
console.log(JSON.stringify({
 allJS:size(files.filter(f=>f.endsWith(".js"))),rootRefs:size(referenced),
 allCSS:size(files.filter(f=>f.endsWith(".css"))),
}));
