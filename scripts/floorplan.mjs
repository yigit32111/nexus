import fs from "node:fs";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import ts from "typescript";

const roots=["app","components","lib","utils","types"];
const sourceFile=/\.(?:ts|tsx|js|jsx|mjs)$/;
const safeName=/^[A-Za-z0-9_()[\].@-]+$/;
const sensitive=/(?:^|[._-])(?:secret|secrets|credential|credentials|private-key|service-key)(?:[._-]|$)/i;
const httpMethods=new Set(["GET","POST","PUT","PATCH","DELETE","HEAD","OPTIONS"]);
const services=new Map([["openrouter.ai","OpenRouter"],["api.groq.com","Groq"],["api.openai.com","OpenAI"],["generativelanguage.googleapis.com","Google Gemini"],["api.tavily.com","Tavily"],["api.lemonsqueezy.com","Lemon Squeezy"]]);
const groupOf=p=>p.startsWith("app/api/")?"api":p.startsWith("app/")?"screens":p.startsWith("components/")?"components":p.startsWith("lib/billing/")?"billing":p.startsWith("lib/")?"engines":p.startsWith("utils/")?"infra":"types";
function routeOf(p){
 if(!/^app\/api\/.+\/route\.(?:ts|js)$/.test(p))return undefined;
 return "/"+p.slice(4).replace(/\/route\.(?:ts|js)$/,"").split("/").filter(s=>!s.startsWith("(")&&!s.startsWith("@")).join("/");
}
export function buildFloorplan(root){
 const paths=[];
 function walk(dir){
  if(!fs.existsSync(dir)||fs.lstatSync(dir).isSymbolicLink())return;
  for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
   if(ent.name.startsWith(".")||!safeName.test(ent.name)||sensitive.test(ent.name)||ent.isSymbolicLink()||["node_modules","generated","__tests__"].includes(ent.name))continue;
   const full=path.join(dir,ent.name);
   if(ent.isDirectory())walk(full);
   else if(ent.isFile()&&sourceFile.test(ent.name)&&!ent.name.endsWith(".d.ts")&&fs.statSync(full).size<=2_000_000)paths.push(path.relative(root,full).split(path.sep).join("/"));
  }
 }
 for(const dir of roots)walk(path.join(root,dir));
 paths.sort();
 if(paths.length>5000)throw Error("Floorplan source limit exceeded");
 const known=new Set(paths),nodes=[],edges=[],seen=new Set(),routeIndex=new Map();
 const add=(from,to,kind)=>{
  if(from===to)return;
  const key=JSON.stringify([from,to,kind]);
  if(!seen.has(key)){seen.add(key);edges.push({from,to,kind});}
 };
 for(const p of paths){
  const route=routeOf(p);
  nodes.push({id:p,label:path.posix.basename(p),group:groupOf(p),...(route?{route,methods:[]}:{})});
  if(route)routeIndex.set(route,p);
 }
 function resolve(from,spec){
  if(!spec.startsWith(".")&&!spec.startsWith("@/"))return;
  const base=path.posix.normalize(spec.startsWith("@/")?spec.slice(2):path.posix.join(path.posix.dirname(from),spec));
  return [base,...[".ts",".tsx",".js",".jsx",".mjs"].map(x=>base+x),...[".ts",".tsx",".js",".jsx"].map(x=>base+"/index"+x)].find(x=>known.has(x));
 }
 const external=new Set();
 function service(from,name){
  const id="service:"+name;external.add(name);add(from,id,"service");
 }
 function request(from,spec){
  if(spec.startsWith("/api/")){
   const endpoint=spec.split(/[?#]/,1)[0],target=routeIndex.get(endpoint);
   if(target)add(from,target,"request");
  }else if(spec.startsWith("https://")){
   try{const host=new URL(spec).hostname;const name=services.get(host);if(name)service(from,name);else if(host.endsWith(".supabase.co"))service(from,"Supabase");}catch{}
  }
 }
 for(const node of nodes){
  const file=ts.createSourceFile(node.id,fs.readFileSync(path.join(root,node.id),"utf8"),ts.ScriptTarget.Latest,true,node.id.endsWith(".tsx")?ts.ScriptKind.TSX:undefined);
  const imported=spec=>{const target=resolve(node.id,spec);if(target)add(node.id,target,"import");if(spec==="@supabase/ssr"||spec==="@supabase/supabase-js")service(node.id,"Supabase SDK");};
  function visit(n){
   if((ts.isImportDeclaration(n)||ts.isExportDeclaration(n))&&n.moduleSpecifier&&ts.isStringLiteral(n.moduleSpecifier))imported(n.moduleSpecifier.text);
   if(ts.isCallExpression(n)&&n.arguments.length){
    const arg=n.arguments[0];
    if(ts.isStringLiteral(arg)||ts.isNoSubstitutionTemplateLiteral(arg)){
     if(n.expression.kind===ts.SyntaxKind.ImportKeyword||ts.isIdentifier(n.expression)&&n.expression.text==="require")imported(arg.text);
     if(ts.isIdentifier(n.expression)&&n.expression.text==="fetch")request(node.id,arg.text);
    }
   }
   if(node.route&&n.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)){
    if(ts.isFunctionDeclaration(n)&&n.name&&httpMethods.has(n.name.text))node.methods.push(n.name.text);
    if(ts.isVariableStatement(n))for(const d of n.declarationList.declarations)if(ts.isIdentifier(d.name)&&httpMethods.has(d.name.text))node.methods.push(d.name.text);
   }
   ts.forEachChild(n,visit);
  }
  visit(file);
  if(node.methods)node.methods=[...new Set(node.methods)].sort();
 }
 for(const name of [...external].sort())nodes.push({id:"service:"+name,label:name,group:"services"});
 edges.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 return {schema:1,nodes,edges};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
 const graph=buildFloorplan(root);
 if(!graph.nodes.length)throw Error("Floorplan source inventory is empty");
 const dest=path.join(root,"lib","floorplan","generated","map.json");
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 fs.writeFileSync(dest,JSON.stringify(graph)+"\n",{mode:0o600});
 console.log("Floorplan: "+graph.nodes.length+" nodes, "+graph.edges.length+" connections");
}
