import {inflateRawSync} from "node:zlib";

// Read one explicitly named member, not an entire archive. No filesystem access.
const LIMIT=2*1024*1024;
const fail=()=>new Error("Unsupported or invalid ZIP");
function crc32(data:Uint8Array):number{
 let c=0xffffffff;
 for(const b of data){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}
 return (c^0xffffffff)>>>0;
}
export function readBoundedZipMember(input:Buffer,name:string):Buffer{
 if(input.length<22||input.length>LIMIT)throw fail();
 const wanted=Buffer.from(name,"utf8");
 let e=-1;
 for(let i=input.length-22;i>=Math.max(0,input.length-65557);i--){
  if(input.readUInt32LE(i)===0x06054b50&&i+22+input.readUInt16LE(i+20)===input.length){e=i;break;}
 }
 if(e<0||input.readUInt16LE(e+4)!==0||input.readUInt16LE(e+6)!==0)throw fail();
 const count=input.readUInt16LE(e+10),size=input.readUInt32LE(e+12),start=input.readUInt32LE(e+16);
 if(count<1||count>2048||input.readUInt16LE(e+8)!==count||start+size!==e)throw fail();
 let pos=start;
 let found:{flags:number;method:number;crc:number;compressed:number;plain:number;offset:number}|undefined;
 for(let i=0;i<count;i++){
  if(pos+46>e||input.readUInt32LE(pos)!==0x02014b50)throw fail();
  const n=input.readUInt16LE(pos+28),extra=input.readUInt16LE(pos+30),comment=input.readUInt16LE(pos+32);
  const next=pos+46+n+extra+comment;
  if(next>e||input.readUInt16LE(pos+34)!==0)throw fail();
  if(input.subarray(pos+46,pos+46+n).equals(wanted)){
   if(found)throw fail();
   found={flags:input.readUInt16LE(pos+8),method:input.readUInt16LE(pos+10),crc:input.readUInt32LE(pos+16),compressed:input.readUInt32LE(pos+20),plain:input.readUInt32LE(pos+24),offset:input.readUInt32LE(pos+42)};
  }
  pos=next;
 }
 if(pos!==e||!found)throw fail();
 const {flags,method,crc,compressed,plain,offset}=found;
 if((flags&~0x080e)!==0||![0,8].includes(method)||plain>LIMIT||compressed>LIMIT||offset+30>start||input.readUInt32LE(offset)!==0x04034b50)throw fail();
 if(input.readUInt16LE(offset+6)!==flags||input.readUInt16LE(offset+8)!==method)throw fail();
 const n=input.readUInt16LE(offset+26),extra=input.readUInt16LE(offset+28),dataStart=offset+30+n+extra;
 if(dataStart+compressed>start||!input.subarray(offset+30,offset+30+n).equals(wanted))throw fail();
 if(!(flags&8)&&(input.readUInt32LE(offset+14)!==crc||input.readUInt32LE(offset+18)!==compressed||input.readUInt32LE(offset+22)!==plain))throw fail();
 const packed=input.subarray(dataStart,dataStart+compressed);
 const output=method===0?packed:inflateRawSync(packed,{maxOutputLength:LIMIT});
 if(output.length!==plain||crc32(output)!==crc)throw fail();
 return output;
}
