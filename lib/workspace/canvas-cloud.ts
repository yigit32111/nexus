import {alpha4CanaryAccountAllowed} from "../core/alpha4-canary.ts";
import {validateCanvasDraft} from "./canvas-draft.ts";
import type {CanvasDoc} from "../../types/nexus";
export const CANVAS_CLOUD_MAX_BYTES=2*1024*1024;
export type CanvasCloudSnapshot={revision:number;doc:CanvasDoc|null};
export function parseCanvasCloudSnapshot(value:unknown,allowZero=true):CanvasCloudSnapshot|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const row=value as Record<string,unknown>;
 if(Object.keys(row).length!==2||!Object.hasOwn(row,"revision")||!Object.hasOwn(row,"doc"))return null;
 const revision=row.revision;
 if(typeof revision!=="number"||!Number.isSafeInteger(revision)||revision<(allowZero?0:1)||revision>=Number.MAX_SAFE_INTEGER)return null;
 if(!Object.prototype.hasOwnProperty.call(row,"doc"))return null;
 const doc=row.doc===null?null:validateCanvasDraft(row.doc);
 if(row.doc!==null&&!doc)return null;
 const snapshot={revision,doc};
 if(new TextEncoder().encode(JSON.stringify(snapshot)).byteLength>CANVAS_CLOUD_MAX_BYTES)return null;
 return snapshot;
}
type Flags=Readonly<Record<string,string|undefined>>;
type Account={id:string;is_anonymous?:boolean};
export function canvasCloudRolloutAllowed(env:Flags,user:Account|null,owner:boolean){
 return env.NEXUS_CANVAS_CLOUD_ENABLED==="true"&&!!user&&user.is_anonymous!==true&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(user.id)&&(owner||env.NEXUS_CANVAS_CLOUD_ALL_USERS==="true"||alpha4CanaryAccountAllowed(env,user.id));
}
export function canvasCloudAccess(env:Flags,user:Account|null,expected:string|null,owner=false){
 return canvasCloudRolloutAllowed(env,user,owner)&&user?.id===expected;
}
