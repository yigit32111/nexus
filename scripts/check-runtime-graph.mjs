// Resolve value edges under the application source roots. Dynamic imports are
// recorded separately: they do not form synchronous initialization cycles.
import ts from "typescript";
import {readFileSync,readdirSync,statSync} from "node:fs";
import {join,dirname,normalize} from "node:path";
const roots=["app","lib","components","utils","types","proxy.ts","next.config.ts"];
const files=new Set();
function visit(path){
  if(statSync(path).isDirectory())for(const item of readdirSync(path))visit(join(path,item));
  else if(/\.tsx?$/.test(path)&&!path.endsWith(".d.ts"))files.add(path);
}
roots.forEach(visit);
function resolve(file,specifier){
  if(!specifier.startsWith("."))return;
  const path=normalize(join(dirname(file),specifier));
  return [path,path+".ts",path+".tsx",join(path,"index.ts"),join(path,"index.tsx")].find(v=>files.has(v));
}
const graph=new Map(),asyncEdges=[];
for(const file of files){
  const edges=new Set();
  const root=ts.createSourceFile(file,readFileSync(file,"utf8"),ts.ScriptTarget.Latest);
  function walk(node){
    if(ts.isCallExpression(node)&&node.expression.kind===ts.SyntaxKind.ImportKeyword&&node.arguments.length===1&&ts.isStringLiteral(node.arguments[0])){
      const target=resolve(file,node.arguments[0].text);
      if(target)asyncEdges.push([file,target]);
    }
    if((ts.isImportDeclaration(node)||ts.isExportDeclaration(node))&&node.moduleSpecifier){
      const target=resolve(file,node.moduleSpecifier.text);
      const clause=node.importClause;
      const names=clause?.namedBindings??node.exportClause;
      if(target&&!clause?.isTypeOnly&&!node.isTypeOnly&&(clause?.name||!names?.elements?.length||names.elements.some(el=>!el.isTypeOnly)))edges.add(target);
    }
    ts.forEachChild(node,walk);
  }
  walk(root);
  graph.set(file,edges);
}
const stack=[],low=new Map(),seen=new Map(),open=new Set(),cycles=[];
function connect(file){
  const index=seen.size;
  seen.set(file,index);low.set(file,index);
  stack.push(file);open.add(file);
  for(const dep of graph.get(file)){
    if(!seen.has(dep)){connect(dep);low.set(file,Math.min(low.get(file),low.get(dep)));}
    else if(open.has(dep))low.set(file,Math.min(low.get(file),seen.get(dep)));
  }
  if(low.get(file)!==index)return;
  const component=[];
  do{const next=stack.pop();open.delete(next);component.push(next)}while(component.at(-1)!==file);
  if(component.length>1||graph.get(file).has(file))cycles.push(component.sort());
}
for(const file of files)if(!seen.has(file))connect(file);
console.log(JSON.stringify({files:files.size,edges:[...graph.values()].reduce((count,v)=>count+v.size,0),dynamic:asyncEdges.length,cycles}));
if(cycles.length)process.exitCode=1;
