// Strip only redundant final formatting instructions from explicit public search
// requests. Leave the original prompt intact for privacy checks and generation.
export function lookupText(raw:string){
 if(!/^search the web\b/iu.test(raw)||raw.length>360)return raw;
 return raw.replace(/(?: +if you cannot verify (?:a field|it), say so\.)? +under \d{1,3} words\.?$/iu,"");
}
export function selfContainedRate(q:string){
 return /\b(?:yuzde|oran\w*|percentage|percent|ratio)\b|%/u.test(q)
  && (q.match(/\b\d+(?:[.,]\d+)?\b/gu)??[]).length>=2
  && /\b(?:hesapla\w*|kac|islemleri|calculate|how much|what percentage)\b/u.test(q)
  && !/\b(?:web\w*|intern\w*|kaynak\w*|ara|arastir|arastirma yap|dogrula\w*|guncel\w*|bugun|fiyat\w*|kur\w*|search|verify|latest|today|current|sources?|(?:19|20)\d\d)\b/u.test(q);
}
