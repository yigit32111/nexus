import {deflateSync} from "node:zlib";
import {writeFileSync,mkdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
// One geometric N mark for browser favicon, install icons and Apple touch icon.
// The entire foreground is inside the central mask-safe 80% diameter.
export const logoShapes=[
 {color:[42,35,6],points:[[26,46],[46,26],[146,26],[166,46],[166,146],[146,166],[46,166],[26,146]]},
 {color:[12,12,12],points:[[28,47],[47,28],[145,28],[164,47],[164,145],[145,164],[47,164],[28,145]]},
 {color:[255,213,0],points:[[51,52],[73,52],[141,120],[141,141],[119,141],[51,73]]},
 {color:[245,245,245],points:[[51,79],[73,101],[73,141],[51,141]]},
 {color:[245,245,245],points:[[119,52],[141,52],[141,114],[119,92]]},
];
const bg=[8,8,8];
const hex=c=>"#"+c.map(x=>x.toString(16).padStart(2,"0")).join("");
export const svgLogo=()=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect width="192" height="192" rx="32" fill="'+hex(bg)+'"/>'+logoShapes.map(s=>'<polygon points="'+s.points.map(p=>p.join(",")).join(" ")+'" fill="'+hex(s.color)+'"/>').join("")+'</svg>\n';
function inside(x,y,points){
 let hit=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [a,b]=points[i],[c,d]=points[j];
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
 }
 return hit;
}
function sample(x,y){
 for(let i=logoShapes.length-1;i>=0;i--)if(inside(x,y,logoShapes[i].points))return logoShapes[i].color;
 return bg;
}
function crc32(buffer){
 let crc=0xffffffff;
 for(const byte of buffer){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 return (crc^0xffffffff)>>>0;
}
function chunk(type,bytes){
 const tag=Buffer.from(type),head=Buffer.alloc(4),tail=Buffer.alloc(4);
 head.writeUInt32BE(bytes.length);tail.writeUInt32BE(crc32(Buffer.concat([tag,bytes])));
 return Buffer.concat([head,tag,bytes,tail]);
}
export function renderPng(size){
 if(![180,192,512].includes(size))throw Error("Unsupported icon size");
 const stride=size*3+1,raw=Buffer.alloc(stride*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const sum=[0,0,0];
  for(const dy of [.25,.75])for(const dx of [.25,.75]){
   const color=sample((x+dx)*192/size,(y+dy)*192/size);
   for(let c=0;c<3;c++)sum[c]+=color[c];
  }
  for(let c=0;c<3;c++)raw[y*stride+1+x*3+c]=Math.round(sum[c]/4);
 }
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ihdr),chunk("IDAT",deflateSync(raw,{level:9})),chunk("IEND",Buffer.alloc(0))]);
}
export function generateIcons(directory){
 mkdirSync(directory,{recursive:true});
 writeFileSync(join(directory,"icon.svg"),svgLogo());
 for(const [name,size] of [["nexus-app-192-v2.png",192],["nexus-app-512-v2.png",512],["nexus-apple-180-v2.png",180]])writeFileSync(join(directory,name),renderPng(size));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)generateIcons(resolve("public"));
