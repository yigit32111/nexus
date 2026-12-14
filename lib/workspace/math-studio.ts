type Fn=(x:number)=>number;
const unaryFunctions:Record<string,(v:number)=>number>={sin:Math.sin,cos:Math.cos,tan:Math.tan,sqrt:Math.sqrt,abs:Math.abs,ln:Math.log,log:Math.log10,exp:Math.exp};
export function compileExpression(raw:string):Fn{
 if(!raw.trim()||raw.length>256)throw Error("expression");
 const input=raw.trim().replace(/−/g,"-").replace(/×/g,"*").replace(/÷/g,"/").replace(/π/g,"pi").toLowerCase();
 const tokens:string[]=[];let rest=input;
 while(rest.length){
  const whitespace=/^\s+/.exec(rest);if(whitespace){rest=rest.slice(whitespace[0].length);continue}
  const match=/^(?:\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[a-z]+|[+\-*/^()])/.exec(rest);
  if(!match||tokens.length>=128)throw Error("expression");
  tokens.push(match[0]);rest=rest.slice(match[0].length);
 }
 let i=0;
 const take=(s:string)=>tokens[i]===s?(i++,true):false;
 function expr(depth:number):Fn{
  let left=product(depth);
  while(tokens[i]==="+"||tokens[i]==="-"){const op=tokens[i++],a=left,b=product(depth);left=x=>op==="+"?a(x)+b(x):a(x)-b(x)}
  return left;
 }
 function product(depth:number):Fn{
  let left=unary(depth);
  while(tokens[i]==="*"||tokens[i]==="/"){const op=tokens[i++],a=left,b=unary(depth);left=x=>op==="*"?a(x)*b(x):a(x)/b(x)}
  return left;
 }
 function unary(depth:number):Fn{
  if(depth>32)throw Error("depth");
  if(take("+"))return unary(depth+1);
  if(take("-")){const a=unary(depth+1);return x=>-a(x)}
  const a=atom(depth);
  if(take("^")){const b=unary(depth+1);return x=>Math.pow(a(x),b(x))}
  return a;
 }
 function atom(depth:number):Fn{
  if(take("(")){const a=expr(depth+1);if(!take(")"))throw Error("expression");return a}
  const token=tokens[i++];if(!token)throw Error("expression");
  if(token==="x")return x=>x;
  if(token==="pi")return ()=>Math.PI;
  if(token==="e")return ()=>Math.E;
  if(Object.hasOwn(unaryFunctions,token)){
   const f=unaryFunctions[token];if(!take("("))throw Error("expression");
   const a=expr(depth+1);if(!take(")"))throw Error("expression");return x=>f(a(x));
  }
  if(!/^\d|^\.\d/.test(token)||!Number.isFinite(Number(token)))throw Error("expression");
  const value=Number(token);return ()=>value;
 }
 const fn=expr(0);if(i!==tokens.length)throw Error("expression");
 return x=>Number.isFinite(x)?fn(x):NaN;
}
export type GraphPoint={x:number;y:number};
export function sampleGraph(fn:Fn,xmin:number,xmax:number,ymin:number,ymax:number):GraphPoint[][]{
 if(![xmin,xmax,ymin,ymax].every(v=>Number.isFinite(v)&&Math.abs(v)<=100000)||xmin>=xmax||ymin>=ymax)throw Error("range");
 const segments:GraphPoint[][]=[];let segment:GraphPoint[]=[];
 const close=()=>{if(segment.length>1)segments.push(segment);segment=[]};
 for(let i=0;i<=400;i++){
  const x=xmin+(xmax-xmin)*i/400,y=fn(x);
  if(!Number.isFinite(y)||y<ymin||y>ymax){close();continue}
  const prev=segment.at(-1);
  if(prev){
   const mid=fn((prev.x+x)/2);
   if(!Number.isFinite(mid)||mid<ymin||mid>ymax||Math.abs(y-prev.y)>(ymax-ymin)*0.5||Math.abs(mid-(prev.y+y)/2)>(ymax-ymin)*0.15)close();
  }
  segment.push({x,y});
 }
 close();return segments;
}
export type EquationResult={kind:"all"|"none"|"linear"|"double"|"two"|"complex";roots:number[];discriminant?:number;real?:number;imaginary?:number};
export function solveEquation(a:number,b:number,c:number):EquationResult{
 if(![a,b,c].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e9&&(v===0||Math.abs(v)>=1e-9)))throw Error("coefficients");
 if(a===0){if(b===0)return {kind:c===0?"all":"none",roots:[]};return {kind:"linear",roots:[-c/b]}}
 const d=b*b-4*a*c;
 if(d===0)return {kind:"double",roots:[-b/(2*a)],discriminant:d};
 if(d<0)return {kind:"complex",roots:[],discriminant:d,real:-b/(2*a),imaginary:Math.sqrt(-d)/(2*Math.abs(a))};
 const q=-0.5*(b+(b>=0?1:-1)*Math.sqrt(d));
 const roots=[q/a,c/q].sort((x,y)=>x-y);
 return {kind:"two",roots,discriminant:d};
}
export function rightTriangle(a:number,b:number){
 if(![a,b].every(v=>Number.isFinite(v)&&v>0&&v<=1e6))throw Error("length");
 return {hypotenuse:Math.hypot(a,b),area:a*b/2,perimeter:a+b+Math.hypot(a,b)};
}
