import {evidenceConflicts} from "./research-quality.ts";
import {assessRequestedFacets,focusedFacetQuery} from "./research-facets.ts";
import {foldIntent,directTextTask} from "./local-intent.ts";

export type ResearchNeed="NONE"|"OPTIONAL"|"REQUIRED"|"DEEP_RESEARCH"|"HIGH_STAKES";
export const researchLimits={
 QUICK:{queries:2,candidates:5,deadline:4500,rounds:2},
 STANDARD:{queries:5,candidates:15,deadline:14000,rounds:3},
 DEEP:{queries:12,candidates:40,deadline:35000,rounds:7},
};
export type ResearchMode=keyof typeof researchLimits;
export function researchNeed(text:string):ResearchNeed{
 const q=foldIntent(text.trim());
 if(!q||directTextTask(q)||/^(?:hi|hello|selam|merhaba|thanks|tesekkurler)[!. ]*$|^[\d\s+*/=?.()-]+$|^(?:translate|rewrite|summarize|cevir|ozetle|duzelt|write (?:a )?(?:poem|story)|siir yaz)\b|\b(?:cevir|ozetle|hikaye yaz|metni duzelt)$/u.test(q))return "NONE";
 if(/\b(?:hukuk\w*|yasal|legal|kanun|yatirim|finans\w*|investment|tax|vergi|medical|tedavi|ilac)\b/.test(q))return "HIGH_STAKES";
 if(/\b(?:karsilastir\w*|compare|arastir\w*|research|academic|akademik|guvenilir\w*|independent|multi.source|deep dive)\b/.test(q))return "DEEP_RESEARCH";
 if(/\b(?:haber\w*|news|current|today|latest|new technologies|guncel\w*|bugun|en son|yeni teknoloj\w*|pricing|prices?|fiyat\w*|exchange rate|doviz|kuru|sirket\w*|company|ceo|surum\w*|versions?|release|api docs?|documentation|dokuman\w*|mac sonucu|skor\w*|score\w*|sources?|kaynak\w*|verify|fact.check|dogrula\w*|is it true|dogru mu)\b/u.test(q))return "REQUIRED";
 if(/\b(?:javascript|python|typescript|programlama|function|fonksiyon|for loop)\b/u.test(q))return "NONE";
 return "OPTIONAL";
}
const facets=[
 ["resmî şirket kimliği","official company registry"],["fiyat komisyon","official fees pricing"],
 ["koşullar","terms of service"],["bağımsız değerlendirme","independent reviews"],
 ["entegrasyon","API integration docs"],["geçmiş","company history"],
] as const;
export function planResearch(query:string,mode:ResearchMode){
 const limits=researchLimits[mode];
 const q=foldIntent(query);
 const company=/\b(?:sirket\w*|company|komisyon\w*|guvenilir\w*)\b/.test(q);
 const en=/\b(?:the|of|company|research|compare|latest|what|how|find|prices?)\b/.test(q);
 const aspects=company?facets:[["resmî kaynak","official documentation"],["birincil çalışma","primary study"],["bağımsız inceleme","independent evidence"]];
 const seen=new Set<string>();
 const queries:string[]=[];
 for(const term of [query,...aspects.map(pair=>query+" "+pair[en?1:0])]){
  const key=[...new Set(foldIntent(term).match(/[\p{L}\p{N}]+/gu))].sort().join(" ");
  if(!key||term.length>250||seen.has(key))continue;
  seen.add(key);queries.push(term);
 }
 return {...limits,mode,queries:queries.slice(0,limits.queries)};
}

/** Choose from bounded public intent and fixed facet vocabulary only.
 * No extracted sentence or model text may become a follow-up search. */
export function nextResearchQuery(plan:ReturnType<typeof planResearch>,rows:readonly Passage[],attempts:readonly string[]){
 if(attempts.length>=Math.min(plan.rounds,researchLimits[plan.mode].queries))return;
 const original=plan.queries[0];
 if(!original)return;
 const key=(s:string)=>[...new Set(foldIntent(s).match(/[\p{L}\p{N}]+/gu))].sort().join(" ");
 const seen=new Set(attempts.map(key));
 const focused=focusedFacetQuery(original,assessRequestedFacets(original,rows));
 const candidates=[focused,...plan.queries.slice(1)];
 return candidates.find((q):q is string=>!!q&&q.length<=250&&!seen.has(key(q)));
}

type Passage={title:string;excerpt?:string;publishedAt?:string;coverage?:string;url:string};
// Inspect gaps on the merged set. Never put external evidence in a new query.
export function missingEvidence(query:string,rows:readonly Passage[],fresh:boolean){
 const evidence=foldIntent(rows.map(r=>r.title+" "+r.excerpt).join(" "));
 const q=foldIntent(query);
 if(rows.length<2||evidenceConflicts(rows).length>0||assessRequestedFacets(query,rows).missing.length>0||fresh&&!rows.some(r=>r.publishedAt))return true;
 if(/resmi|official|documentation/.test(q)&&!rows.some(r=>r.coverage?.startsWith("Resmî")))return true;
 const required=[/komisyon|fiyat|pricing|fees/,/terms|kosul/,/review|degerlendirme/,/integration|entegrasyon/];
 if(required.some(re=>re.test(q)&&!re.test(evidence)))return true;
 return /(?:desteklemiyor|not supported)/.test(evidence)&&/(?:destekliyor|is supported)/.test(evidence);
}
