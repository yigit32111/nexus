import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
const packageName=/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i;
const severities=["info","low","moderate","high","critical"];
function isObject(value){return value!==null&&typeof value==="object"&&!Array.isArray(value)}
/** Only registry package names, severity, boolean fix availability and public advisory IDs.
 * Never emit advisory descriptions, arbitrary URLs, file paths or raw scanner reports. */
export function summarizeAudit(report,scope){
 if(!["all","runtime"].includes(scope)||!isObject(report)||report.error||!isObject(report.metadata?.vulnerabilities)||!isObject(report.vulnerabilities))throw Error("Invalid or incomplete audit report");
 const counts={};
 for(const level of [...severities,"total"]){
  const n=report.metadata.vulnerabilities[level];
  if(!Number.isSafeInteger(n)||n<0)throw Error("Invalid audit count");
  counts[level]=n;
 }
 if(severities.reduce((sum,level)=>sum+counts[level],0)!==counts.total)throw Error("Inconsistent audit counts");
 const packages=[];
 for(const [name,item] of Object.entries(report.vulnerabilities)){
  if(name.length>214||!packageName.test(name)||!isObject(item)||!severities.includes(item.severity))throw Error("Invalid package advisory");
  const advisories=new Set();
  for(const entry of Array.isArray(item.via)?item.via:[]){
   if(!isObject(entry)||typeof entry.url!=="string")continue;
   const match=entry.url.match(/^https:\/\/github\.com\/advisories\/(GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4})$/i);
   if(match)advisories.add(match[1].toUpperCase());
  }
  const fix=item.fixAvailable===true||isObject(item.fixAvailable);
  const version=isObject(item.fixAvailable)&&item.fixAvailable.name===name&&typeof item.fixAvailable.version==="string"&&/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i.test(item.fixAvailable.version)?item.fixAvailable.version:undefined;
  packages.push({name,severity:item.severity,direct:item.isDirect===true,fixAvailable:fix,...(version?{suggestedVersion:version}:{}),advisories:[...advisories].sort()});
 }
 if(packages.length!==counts.total)throw Error("Audit package list is incomplete");
 return {scope,counts,packages:packages.sort((a,b)=>severities.indexOf(b.severity)-severities.indexOf(a.severity)||a.name.localeCompare(b.name))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const result=summarizeAudit(JSON.parse(readFileSync(process.argv[2],"utf8")),process.argv[3]);
  console.log(JSON.stringify(result));
  if(result.counts.moderate+result.counts.high+result.counts.critical>0)process.exitCode=1;
 }catch{console.error("Audit report unavailable or invalid");process.exitCode=2;}
}
