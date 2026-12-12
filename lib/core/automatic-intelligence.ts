import {directTextTask,foldIntent as norm} from "./local-intent.ts";
import {lookupText,selfContainedRate} from "./search-intent.ts";
import {standaloneGreeting,standaloneCheckIn} from "./greeting-context.ts";
import {privacyIntentText} from "./answer-refinement.ts";
/** Deterministic, no extra model call. Preferences remain authoritative for privacy. */
const privateTerms=/\b(?:benim|bana ait|bizim|adim|adresim|sifrem|hesabim|arkadasim|annem|babam|ailem|telefonum|api[ _-]?key|password|parola|iban|secret|tc kimlik|ev adresi)\b/u;
const transform=/\b(?:cevir|tercume|translate|duzenle|yeniden yaz|rewrite|ozetle|summarize|dilbilgisi|gramer|hikaye yaz|siir yaz|senaryo yaz|kod yaz|kodla|debug|hata ayikla)\b/u;
const external=/\b(?:arastir\w*|research|dogrula\w*|kaynaklari bul|kaynak goster|kaynakli|kaynaklarla|internette|webde|webden|online|resmi belgeler|resmi dokuman|dokumantasyon)\b/u;
const current=/\b(?:bugun|dun|guncel\w*|latest|current|en son|son dakika|fiyat\w*|kur\w*|hava durumu|saat kac|202[6-9]|203\d|secim|haber\w*|sonuc\w*|surum\w*|version|release|stok\w*)\b/u;
const comparisonIntent=/\b(?:karsilastir\w*|compare\w*|versus|vs|hangisi|farklari|alternatif\w*)\b/u;
const changingProduct=/\b(?:model\w*|surum\w*|fiyat\w*|abonelik\w*|plan\w*|paket\w*|api|ozellik\w*|performans\w*|token\w*)\b/u;
const knownPlatform=/\b(?:openai|chatgpt|gpt(?:-\d+)?|claude|anthropic|gemini|deepseek|qwen|grok|openrouter|llmgateway(?:\.io)?|litellm|nvidia|geforce|radeon|iphone|android)\b/u;
const complex=/\b(?:kapsamli|detayli|ayrintili|derinlemesine|karsilastir\w*|analiz\w*|strateji|mimari|adim adim|ispat\w*|denklem\w*|algoritma\w*|matematik\w*|debug|research|compare|comprehensive|architecture|proof|tradeoffs)\b/u;
/** Whole-message allowlist for ordinary conversational acknowledgements.
 * No arbitrary suffix, question, command, private data or contextual task matching.
 * Preserve the full chat history; only skip planner and automatic web discovery. */
export function isSimpleSmallTalk(query:string){
 if(typeof query!=="string"||query.length>100||/[\r\n\x00-\x1f]/u.test(query))return false;
 const q=norm(query.trim()).replace(/[,!.]+/g," ").replace(/ +/g," ").trim();
 return /^(?:iyiyim|iyidir|cok iyiyim|ben de iyiyim|bende iyiyim|iyiyim tesekkurler|iyiyim sag ol|iyiyim sen nasilsin|spordan geldim|antrenmandan geldim|okuldan geldim|eve geldim|pc actim|bilgisayari actim|iyiyim (?:spordan|antrenmandan|okuldan) (?:geldim|gedlim)(?: (?:pc|bilgisayari) actim)?|i'm good|im good|i am good|doing well|i'm fine|im fine|i am fine)$/u.test(q);
}
export type IntelligencePrefs={intelligenceMode?:unknown;webSearch?:unknown;webAccess?:unknown;multiStepResearch?:unknown;compressWebContext?:unknown;searchCache?:unknown;responseCache?:unknown;thinkingMode?:unknown};
export function automaticIntelligence(query:string,prefs:IntelligencePrefs,scope:{attachments:boolean;comparison:boolean;live:boolean;contextual?:boolean;specialContext?:boolean}){
 const q=norm(query.trim());
 const enabled=prefs.intelligenceMode!=="manual"&&!scope.comparison&&!scope.live;
 const noWeb=/\b(?:arama yapma|arastirma yapma|internete girme|internete bakma|interneti kullanma|web kullanma|web aramasi yapma|internetsiz|interneti kullanmadan|internete bakmadan|internetten arastirmadan|web kullanmadan|do not search|don.t search|do not browse|no web|without browsing|without searching)\b/u.test(q);
 const webAllowed=prefs.webAccess!==false&&!noWeb;
 const privateInput=privateTerms.test(privacyIntentText(q))||/[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{10,}\b|https?:\/\/|\n|[\x00-\x1f]/iu.test(query);
 const publicShort=!privateInput&&!scope.attachments&&query.trim().length>=3&&lookupText(query.trim()).length<=250;
 const localRate=enabled&&!scope.specialContext&&!scope.attachments&&!prefs.webSearch&&selfContainedRate(q);
 const explicit=!localRate&&(external.test(q)||/\bsearch the web\b/u.test(q));
 const productComparison=comparisonIntent.test(q)&&changingProduct.test(q)&&knownPlatform.test(q);
 const freshQuestion=/\b(?:bugun(?:ku)?|dun(?:ku)?|bu hafta|son dakika|guncel\w*|en son|latest|current|today|yesterday|hava durumu|weather|canli skor|puan durumu|doviz kuru|exchange rate)\b/u.test(q)
  && /\b(?:nedir|ne kadar|kac|kim|hangi\w*|neler|ne oldu|ver|listele|haber\w*|fiyat\w*|durum\w*|skor\w*|model\w*|surum\w*|what|who|which|news|price|weather)\b|\?/u.test(q);
 const wantsResearch=enabled&&!localRate&&webAllowed&&publicShort&&(explicit||productComparison||freshQuestion)&&(!transform.test(q)||/\b(?:internette|webde|dogrula\w*)\b/u.test(q));
 // Conservative local fast path for unambiguously stable school-level questions.
 const direct=enabled&&!scope.attachments&&!scope.contextual&&!scope.specialContext&&!privateInput&&!prefs.webSearch
  &&prefs.thinkingMode!=="deep"&&!current.test(q)&&!explicit&&!/\b(?:web|arama|kaynak|gorsel|resim|haber|internetten)\b/u.test(q)
  ?directTextTask(q):undefined;
 const basicEducation=enabled&&!scope.attachments&&!scope.contextual&&!scope.specialContext&&!privateInput&&prefs.thinkingMode!=="deep"&&/^(?:gunes sistemi|fotosentez|su dongusu|yer cekimi|pisagor teoremi|hucre|solar system|photosynthesis) (?:nedir|ne demek|ne anlama gelir|hakkinda bilgi ver|acikla|what is it)[?.! ]*$/u.test(q)
  && !explicit&&!current.test(q)&&!prefs.webSearch;
 // Exact, self-contained textbook questions and small two-operand arithmetic only.
 // Do not use the shortcut for a conversation-dependent or customized task.
 const stableQuick=enabled&&!scope.attachments&&!scope.contextual&&!scope.specialContext&&!privateInput&&!explicit&&!current.test(q)&&!prefs.webSearch&&prefs.thinkingMode!=="deep"&&(
  /^(?:atom|molekul|mitoz|mayoz|dna|rna|ucgen|asal sayi|kesir|oran|oranti|dogal sayi|tam sayi|isik hizi|ses dalgasi|basinc|kutle|enerji|elektrik akimi|ekosistem|besin zinciri|buharlasma|yogusma|erime|donma|enlem|boylam|dativ|akkusativ|simple present tense|present simple|past simple) (?:nedir|ne demek|ne anlama gelir|acikla)[?.! ]*$/u.test(q)
  || /^(?:\d{1,6} *[+*×−-] *\d{1,6})(?: *= *\??| *kac eder| *kac| *nedir| *\?)?$/u.test(q)
 );
 // Only bypass the extra model on tightly matched, low-risk prompts.
 const simpleDirect=enabled&&!scope.specialContext&&!scope.attachments&&!explicit&&(!current.test(q)||standaloneCheckIn(query))&&!prefs.webSearch&&prefs.thinkingMode!=="deep"&&
   (standaloneGreeting(query)||standaloneCheckIn(query)||/^(?:tesekkurler|tesekkur ederim|sag ol|thanks|thank you)[?.! ]*$/u.test(q));
 const smallTalk=enabled&&!scope.specialContext&&!scope.attachments&&!scope.comparison&&!scope.live&&!privateInput&&!explicit&&!current.test(q)&&!prefs.webSearch&&prefs.thinkingMode!=="deep"&&isSimpleSmallTalk(query);
 const deep=complex.test(q)||query.length>=900;
 // Direct, explicit public lookup needs no second model to choose web access.
 // Broad research, source comparisons, transforms and private contexts retain normal planning.
 const directWeb=wantsResearch&&!scope.specialContext&&!scope.contextual&&!deep&&!transform.test(q)&&!comparisonIntent.test(q)&&prefs.thinkingMode!=="deep"&&
  (/\b(?:web['’]?de|webden|internette|internetten)\b/u.test(q)&&/\b(?:bul|ara|arastir|arastirma yap|dogrula|kontrol et)\b/u.test(q)||/^search the web for\b/u.test(q))&&q.split(/\s+/).length>=4;

 const thinking:"fast"|"balanced"|"deep"=prefs.thinkingMode==="deep"||prefs.thinkingMode==="fast"?prefs.thinkingMode:enabled&&deep?"deep":(stableQuick||smallTalk||directWeb||simpleDirect&&(standaloneGreeting(query)||standaloneCheckIn(query)))?"fast":"balanced";
 // No semantic cache, no fresh/creative/personal responses, no cross-account reuse.
 const stableDefinition=/^(?:[a-z]+(?: [a-z]+){0,4}) (?:nedir|ne demek|ne anlama gelir)[?.! ]*$/u.test(q);
 return {enabled,webAllowed,forceWeb:webAllowed&&prefs.webSearch===true,expandResearch:wantsResearch,
  thinking,workflowHint:enabled&&deep&&!scope.attachments,
  multiStep:webAllowed&&(prefs.multiStepResearch===true||enabled),
  searchCache:webAllowed&&(prefs.searchCache===true||enabled),
  compress:prefs.compressWebContext===true||enabled,
  exactCache:prefs.responseCache===true||(enabled&&publicShort&&stableDefinition&&!current.test(q)&&!external.test(q)&&!transform.test(q)&&!deep),
  publicShort,plannerAllowed:enabled&&!direct&&!localRate&&!basicEducation&&!simpleDirect&&!stableQuick&&!smallTalk&&!directWeb&&!privateInput&&query.trim().length>0&&query.length<=6000,avoidAutomaticWeb:!!direct||localRate||basicEducation||stableQuick||smallTalk||simpleDirect&&(standaloneGreeting(query)||standaloneCheckIn(query))||transform.test(q)&&!wantsResearch&&!/\b(?:internette|webde|dogrula\w*)\b/u.test(q)};
}
export function shouldCompressEvidence(chars:number,count:number,automatic:boolean,explicit:boolean,deep:boolean){
 // Keep rich evidence for complex requests; compress large simple-answer contexts only.
 return explicit||(automatic&&!deep&&count>=3&&chars>4200);
}
