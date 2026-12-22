const units:Record<string,string>={
  "%":"percent","$":"usd",usd:"usd",dolar:"usd",dollars:"usd",dollar:"usd",
  "€":"eur",eur:"eur",euro:"eur",euros:"eur","₺":"try",try:"try",tl:"try",lira:"try",
};
const scales:Record<string,string>={
  bin:"thousand",thousand:"thousand",milyon:"million",million:"million",
  milyar:"billion",billion:"billion",trilyon:"trillion",trillion:"trillion",
};

// Consume a whole numeric token before interpreting it. An unsupported group
// must never be retried as a smaller amount, e.g. "1 500 TL" as "500 TL".
const amount=/\d+(?:[., \u00a0\u202f]\d+)*/gu;
const prefix=/(?<![\p{L}\p{N}])([-−]?)\s*(%|USD|EUR|TRY|TL|[$€₺])\s*([-−]?)\s*$/iu;
const suffix=/^\s*(%|USD|EUR|TRY|TL|dolar|dollars?|euros?|lira|[$€₺])(?![\p{L}\p{N}])/iu;
const scaleAfter=/^\s*(bin|thousand|milyon|million|milyar|billion|trilyon|trillion)(?![\p{L}\p{N}])/iu;
const ambiguousScale=/^\s*(?:(?:k|m|b|mn|bn)\b|milyon|million|milyar|billion|trilyon|trillion)/iu;

function decimalKey(raw:string) {
  const number=raw.replace(/[\u00a0\u202f]/gu," ");
  let whole=number,fraction="";
  if(/^\d+[.,]\d+$/u.test(number)){
    // A lone comma or period before three digits can indicate thousands.
    if(/^[1-9]\d*[.,]\d{3}$/u.test(number))return;
    [whole,fraction]=number.split(/[.,]/u);
  }else if(!/^\d+$/u.test(number)){
    // Group separators must agree and differ from the decimal separator.
    const group=/^[1-9]\d{0,2}([., ])\d{3}(?:\1\d{3})*(?:([.,])(\d{1,6}))?$/u.exec(number);
    if(!group||group[1]===group[2])return;
    fraction=group[3]??"";
    whole=(fraction?number.slice(0,-fraction.length-1):number).replace(/[., ]/gu,"");
  }
  if(whole.length>12||fraction.length>6)return;
  fraction=fraction.replace(/0+$/u,"");
  return String(Number(whole))+(fraction?"."+fraction:"");
}

/** Compare literal monetary amounts and percentages, with no unit conversion. */
export function parseQuantities(text:string) {
  const result=new Map<string,string>();
  const sample=text.slice(0,4000);
  let previousEnd=0;
  for(const match of sample.matchAll(amount)){
    const at=match.index,end=at+match[0].length;
    const value=decimalKey(match[0]);
    if(value===undefined)continue;
    // Never reuse a suffix as the next prefix ("300 TL 12 Mayıs").
    const before=sample.slice(Math.max(previousEnd,at-32),at);
    const after=sample.slice(end,end+48);
    const leading=prefix.exec(before);
    const scale=scaleAfter.exec(after);
    const scaleLength=scale?.[0].length??0;
    const trailing=leading?null:suffix.exec(after.slice(scaleLength));
    const symbol=leading?.[2]??trailing?.[1];
    // English "try 5" is not a price in Turkish lira.
    if(!symbol||(leading&&symbol.toLowerCase()==="try"&&symbol!=="TRY"))continue;
    const unit=units[symbol.toLowerCase()];
    if(!unit||scale&&unit==="percent")continue;
    if(leading){
      if(leading[1]&&leading[3])continue;
      // Exclude adjacent letters and ambiguous shorthand such as "$5M".
      if(!scale&&(/^\p{L}/u.test(after)||ambiguousScale.test(after)))continue;
    }else if(/[\p{L}\p{N}.,]$/u.test(before))continue;
    const sign=leading?(leading[1]||leading[3]):before.match(/[-−]\s*$/u)?.[0];
    let start=at-(leading?.[0].trimStart().length??sign?.length??0);
    const stop=end+scaleLength+(trailing?.[0].length??0);
    // A hyphen joining the ends of a range is not a negative sign.
    const range=sample[start]==="-"&&(/\d\s*$/u.test(sample.slice(Math.max(0,start-8),start))
      ||previousEnd>0&&!sample.slice(previousEnd,start).trim());
    if(range)start=at-sample.slice(start+1,at).trimStart().length;
    previousEnd=stop;
    const magnitude=scale?":"+scales[scale[1].toLowerCase()]:"";
    const key=unit+":"+(sign&&!range?"-":"")+value+magnitude;
    if(!result.has(key))result.set(key,sample.slice(start,stop));
    if(result.size>=16)break;
  }
  return result;
}
