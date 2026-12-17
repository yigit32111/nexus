import {createCipheriv,createDecipheriv,createHmac,randomBytes} from "node:crypto";
const ttlMs=120000;
const maxReplyBytes=8192;
const maxPayloadBytes=12288;
const accountId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hexKey=/^[a-f0-9]{64}$/i;
type Namespace="response"|"research";
/** Distributed storage is restricted to a small, public, stable textbook set.
 * Existing server-derived responseCacheEligible must also pass before any read/write. */
export function distributedDefinitionAllowed(query:string,turns:readonly {role:string;content:unknown}[]){
 if(query.length>100||/[\r\n\x00-\x1f]/u.test(query)||turns.length!==1||turns[0].role!=="user"||turns[0].content!==query)return false;
 const q=query.trim().toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 return /^(?:atom|molekul|mitoz|mayoz|dna|rna|ucgen|asal sayi|kesir|oran|oranti|dogal sayi|tam sayi|isik hizi|ses dalgasi|basinc|kutle|enerji|elektrik akimi|ekosistem|besin zinciri|buharlasma|yogusma|erime|donma|enlem|boylam|dativ|akkusativ|fotosentez|su dongusu|yer cekimi|pisagor teoremi) (?:nedir|ne demek|ne anlama gelir)[?.! ]*$/u.test(q);
}
export class DistributedCacheEnvelope{
 private readonly key:Buffer;
 private readonly indexKey:Buffer;
 private readonly namespace:Namespace;
 constructor(secret:string,namespace:Namespace="response"){
  if(namespace!=="response"&&namespace!=="research")throw Error("CACHE_NAMESPACE_INVALID");
  this.namespace=namespace;
  if(!hexKey.test(secret))throw Error("CACHE_KEY_INVALID");
  const root=Buffer.from(secret,"hex");
  this.key=createHmac("sha256",root).update("nexus:"+namespace+":encryption:v1").digest();
  this.indexKey=createHmac("sha256",root).update("nexus:"+namespace+":index:v1").digest();
 }
 keyFor(account:string,payloadDigest:string):string|undefined{
  if(!accountId.test(account)||!hexKey.test(payloadDigest))return undefined;
  return "nexus:"+this.namespace+":v1:"+createHmac("sha256",this.indexKey).update(JSON.stringify([account.toLowerCase(),payloadDigest.toLowerCase()])).digest("hex");
 }
 private validKey(key:string){return key.startsWith("nexus:"+this.namespace+":v1:")&&/^[a-f0-9]{64}$/.test(key.slice(("nexus:"+this.namespace+":v1:").length));}
 seal(key:string,reply:string,now=Date.now()):string|undefined{
  if(!this.validKey(key)||!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-ttlMs||
   typeof reply!=="string"||!reply.trim()||Buffer.byteLength(reply)>maxReplyBytes)return undefined;
  const nonce=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",this.key,nonce,{authTagLength:16});
  cipher.setAAD(Buffer.from(key,"utf8"));
  const data=Buffer.concat([cipher.update(JSON.stringify({until:now+ttlMs,reply}),"utf8"),cipher.final()]);
  const envelope=Buffer.concat([nonce,cipher.getAuthTag(),data]).toString("base64url");
  return Buffer.byteLength(envelope)<=maxPayloadBytes?envelope:undefined;
 }
 open(key:string,envelope:unknown,now=Date.now()):string|undefined{
  if(!this.validKey(key)||!Number.isSafeInteger(now)||now<0||typeof envelope!=="string"||
   envelope.length>maxPayloadBytes||!/^[A-Za-z0-9_-]+$/.test(envelope))return undefined;
  try{
   const data=Buffer.from(envelope,"base64url");
   if(data.length<29||data.toString("base64url")!==envelope)return undefined;
   const decipher=createDecipheriv("aes-256-gcm",this.key,data.subarray(0,12),{authTagLength:16});
   decipher.setAAD(Buffer.from(key,"utf8"));decipher.setAuthTag(data.subarray(12,28));
   const decoded=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]));
   const value=JSON.parse(decoded);
   if(!value||Object.keys(value).length!==2||!Number.isSafeInteger(value.until)||value.until<=now||value.until>now+ttlMs||
    typeof value.reply!=="string"||!value.reply.trim()||Buffer.byteLength(value.reply)>maxReplyBytes)return undefined;
   return value.reply;
  }catch{return undefined;}
 }
}
