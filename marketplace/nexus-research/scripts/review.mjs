import {sanitizeWebSources,verifyClaims} from "./research.mjs";
let size=0;
const chunks=[];
for await(const chunk of process.stdin){
 size+=chunk.length;
 if(size>65536)throw Error("Input exceeds 64 KiB");
 chunks.push(chunk);
}
let input;
try{input=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{throw Error("Invalid input");}
const rows=sanitizeWebSources(input?.sources);
if(typeof input?.answer!=="string"||!rows.length||rows.length!==input.sources.length)
 throw Error("Supply an answer and 1–6 distinct valid sources in citation order");
console.log(JSON.stringify(verifyClaims(input.answer,rows)));
