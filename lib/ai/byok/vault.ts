// Server module. Key material is read at call time and never exported.
import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import {PersonalError,type Provider} from "../types.ts";
export type Binding={user_id:string;provider:Provider;id:string};
type Env=Record<string,string|undefined>;
export type Envelope={version:string;nonce:string;ciphertext:string;tag:string};
function material(env:Env,version=env.NEXUS_BYOK_KEY_VERSION){
 try{
  if(!version||!/^v[1-9]\d{0,5}$/.test(version))throw Error();
  const raw=JSON.parse(env.NEXUS_BYOK_KEYRING??"")[version];
  if(typeof raw==="string"&&/^[\da-f]{64}$/i.test(raw))return {version,key:Buffer.from(raw,"hex")};
 }catch{/* never include configuration data */}
 throw new PersonalError("CONNECTION_DISABLED");
}
export function configured(env:Env){
 try{material(env);return env.NEXUS_BYOK_ENABLED==="true";}catch{return false;}
}
const associated=(b:Binding,v:string)=>Buffer.from(JSON.stringify(["nexus-byok",v,b.user_id,b.provider,b.id]));
export function seal(b:Binding,value:string,env:Env):Envelope{
 const {version,key}=material(env);
 const nonce=randomBytes(12);
 const cipher=createCipheriv("aes-256-gcm",key,nonce);
 cipher.setAAD(associated(b,version));
 const ciphertext=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);
 return {version,nonce:nonce.toString("base64"),ciphertext:ciphertext.toString("base64"),tag:cipher.getAuthTag().toString("base64")};
}
export function open(b:Binding,record:Envelope,env:Env){
 try{
  const {key}=material(env,record.version);
  const cipher=createDecipheriv("aes-256-gcm",key,Buffer.from(record.nonce,"base64"),{authTagLength:16});
  cipher.setAAD(associated(b,record.version));
  cipher.setAuthTag(Buffer.from(record.tag,"base64"));
  return Buffer.concat([cipher.update(Buffer.from(record.ciphertext,"base64")),cipher.final()]).toString("utf8");
 }catch{throw new PersonalError("CONNECTION_DISABLED");}
}
