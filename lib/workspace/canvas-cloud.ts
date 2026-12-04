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
export function canvasCloudAccess(env:Readonly<Record<string,string|undefined>>,user:{id:string;is_anonymous?:boolean}|null,expected:string|null){
 return env.NEXUS_CANVAS_CLOUD_ENABLED==="true"&&!!user&&user.is_anonymous!==true&&!!user.id&&user.id===expected;
}
