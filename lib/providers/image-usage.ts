/** OpenRouter Images API optionally reports completed request cost in USD.
 * Missing or invalid usage remains unknown, never a fabricated zero.
 */
export function imageCostMicrousd(usage:unknown):number|undefined{
 if(!usage||typeof usage!=="object"||Array.isArray(usage))return undefined;
 const cost=(usage as {cost?:unknown}).cost;
 return typeof cost==="number"&&Number.isFinite(cost)&&cost>=0&&cost<=1000000?Math.ceil(cost*1e6):undefined;
}
export function imageUsageRow(userId:string,provider:"openai"|"openrouter",model:string,feature:"image"|"image_edit",cost:unknown,operationId?:string){
 return {...(operationId?{id:operationId}:{}),user_id:userId,provider:provider==="openrouter"?"OPENROUTER":"OPENAI",model,feature,prompt_tokens:0,completion_tokens:0,...(typeof cost==="number"&&Number.isSafeInteger(cost)&&cost>=0?{cost_microusd:cost}:{})};
}
