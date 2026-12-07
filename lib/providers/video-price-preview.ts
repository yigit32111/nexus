import type {VideoModel} from "./video-catalog.ts";
type Rate={sku:string;perSecond:string;total:string};
/** Pure display-only arithmetic for documented per-second SKUs. Never a quote or a spending authorization. */
export function catalogVideoRates(model:VideoModel|undefined,duration:number,resolution:string):Rate[]{
 if(!model||!Number.isSafeInteger(duration)||duration<1||duration>120||!model.durations.includes(duration)||!model.resolutions.includes(resolution))return [];
 const result:Rate[]=[];
 const skus=["per-video-second","per-video-second-"+resolution.toLowerCase()];
 for(const sku of new Set(skus)){
  const raw=model.pricingSkus?.[sku];
  if(typeof raw!=="string"||!/^\d{1,8}(?:\.\d{1,12})?$/.test(raw))continue;
  // Decimal exact arithmetic; avoid floating-point price rounding.
  const [whole,fraction=""]=raw.split(".");
  const value=BigInt(whole+fraction)*BigInt(duration);
  const digits=value.toString().padStart(fraction.length+1,"0");
  const total=fraction.length?digits.slice(0,-fraction.length)+"."+digits.slice(-fraction.length):digits;
  result.push({sku,perSecond:raw,total});
 }
 return result;
}
