/** Keep internal punctuation (decimals, versions, domains) in the original excerpt.
 * This is a conservative boundary heuristic, not linguistic sentence parsing. */
export function evidenceSentences(text:string):string[]{
 return text.split(/(?<=[.!?])\s+|\r?\n+/u).map(s=>s.trim()).filter(Boolean);
}
/** When no complete passage fits, prefer an original word boundary.
 * Mark an incomplete excerpt explicitly; never manufacture missing digits. */
export function boundedEvidencePrefix(text:string,limit:number):string{
 if(!Number.isSafeInteger(limit)||limit<=0)return "";
 if(text.length<=limit)return text;
 if(limit<2)return "";
 const prefix=text.slice(0,limit-1);
 if(/\s/u.test(text[limit-1])&&prefix.trim())return prefix.trimEnd()+"…";
 const boundary=prefix.search(/\s+\S*$/u);
 if(boundary<=0)return "";
 return prefix.slice(0,boundary).trimEnd()+"…";
}
