/** Exact matching for explicit letter-number identifiers, not semantic equivalence.
 * Examples: ZR-729, OR-72, NX_42. No fuzzy matching or partial numeric suffixes.
 */
export function knowledgeIdentifiers(text:string){
 const normalized=text.normalize("NFKC").toLocaleLowerCase("en-US");
 return [...new Set(normalized.match(/(?<![\p{L}\p{N}_-])[a-z]{2,16}[-_]\d{1,12}(?![\p{L}\p{N}_-])/gu)??[])];
}
export function requestedKnowledgeIdentifiers(query:string){
 return knowledgeIdentifiers(query.slice(0,1024)).slice(0,12);
}
export function matchesKnowledgeIdentifier(requested:readonly string[],content:string){
 if(!requested.length)return true;
 const actual=new Set(knowledgeIdentifiers(content));
 return requested.some(id=>actual.has(id));
}
