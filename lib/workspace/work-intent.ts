export type WorkDestination="compare"|"chart"|"projects"|"agent"|"code"|"math-studio"|"science-simulator"|"study"|"planner"|"pdf-reader"|"student-dashboard"|"research"|"files"|"workflow";
export type WorkIntent={tool:WorkDestination;request:string;code?:string;language?:"javascript"|"numeric"|"python";expression?:string;studyText?:string;studyMode?:"quiz"|"cards"|"adaptive";scienceMode?:"wave"|"inheritance"|"diffusion"|"circuit"|"optics";format?:"pdf"|"docx"|"pptx"|"xlsx"|"txt"|"csv"};
export const WORK_REQUEST_KEY="nexus-work-request-v1";
const destinations=new Set(["code","math-studio","science-simulator","study","planner","pdf-reader","student-dashboard","research","files","workflow"]);
const normalize=(value:string)=>value.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").replace(/\s+/g," ").trim();
const negative=/\b(?:calistirma|uretme|olusturma|hazirlama|acma|yapma|cizme|istemiyorum|gonderme|dont|don't|do not|without|never)\b/u;
export function routeWorkRequest(raw:string):WorkIntent|null{
 const request=raw.trim();if(!request||request.length>6000||request.includes("\0"))return null;
 const q=normalize(request);
 // Explicit supplied code is carried to the isolated runner; never execute on routing.
 const block=request.match(/\x60{3}(js|javascript|python|py|numeric)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}/i);
 if(block){
  const outside=normalize(request.replace(block[0],""));
  if(!negative.test(outside)&&/\b(?:calistir\w*|run|execute|test et)\b/.test(outside)&&!/\b(?:nasil|how to|acikla|explain)\b/.test(outside)&&block[2].length<=4000&&block[1]){
   return {tool:"code",request,code:block[2].trim(),language:/^(js|javascript)$/i.test(block[1])?"javascript":/^(python|py)$/i.test(block[1])?"python":"numeric"};
  }
  return null;
 }
 if(negative.test(q)||/[“”"\x60]/.test(q)||/\b(?:nasil|nedir|ne demek|how to|what is|why|neden|acikla|explain)\b/.test(q)||/^(?:bunu|sunu|that|this|it)\b/.test(q))return null;
 const action=/\b(?:ac|baslat|arastir\w*|research|investigate|olustur\w*|hazirla\w*|yap\w*|ciz\w*|goster\w*|uret\w*|coz\w*|hesapla\w*|calistir\w*|yaz\w*|create|make|open|start|plot|generate|draw|run|execute|solve|prepare|build|calculate|show)\b/;
 if(!action.test(q))return null;
 if(/\b(?:gorsel\w*|resim\w*|poster\w*|afis\w*|image|illustration|picture)\b/.test(q))return null;
 // Explicit multi-stage document tasks use an editable local plan, not automatic execution.
 if(request.length<=2000&&/\b(?:asama asama|adim adim|cok asamali|is akisi|workflow|step by step|multi.stage)\b/.test(q)&&/\b(?:rapor\w*|belge\w*|sunum\w*|pdf|docx|pptx|powerpoint|report|document|presentation)\b/.test(q)&&!/\b(?:arastir\w*|research|investigate|kaynak\w*|sources|web|internet)\b/.test(q))return {tool:"workflow",request};
 // File analysis stays in chat when an attachment exists. Only an explicit reader request navigates here.
 if(/\b(?:pdf|ders kitabi|belge)\b/.test(q)&&/\b(?:okuyucu\w*|not defteri\w*|reader|notebook|sayfa sayfa)\b/.test(q))return {tool:"pdf-reader",request};
 if(/\b(?:kod\w*|javascript|python|program\w*|code|script)\b/.test(q)&&/\b(?:calistir\w*|run|execute|test et|code lab)\b/.test(q))return {tool:"code",request,language:/\bpython\b/.test(q)?"python":/\bsayisal\b/.test(q)?"numeric":"javascript"};
 if(/\b(?:simulasyon\w*|simulator\w*|simulation|virtual experiment|sanal deney)\b/.test(q)&&/\b(?:dalga\w*|wave\w*|optik|optics|kirilma\w*|snell|refraction|elektrik|devre\w*|ohm|circuit|kalitim\w*|mendel|genetik|inheritance|difuzyon\w*|diffusion)\b/.test(q)){
  const scienceMode=/\b(?:optik|optics|kirilma\w*|snell|refraction)\b/.test(q)?"optics":/\b(?:elektrik|devre\w*|ohm|circuit)\b/.test(q)?"circuit":/\b(?:kalitim\w*|mendel|genetik|inheritance)\b/.test(q)?"inheritance":/\b(?:difuzyon\w*|diffusion)\b/.test(q)?"diffusion":"wave";
  return {tool:"science-simulator",request,scienceMode};
 }
 if(/\b(?:fonksiyon\w*|denklem\w*|parabol\w*|function|equation)\b/.test(q)&&/\b(?:grafik\w*|plot|graph|ciz\w*)\b/.test(q)){
  const expression=request.match(/(?:f\s*\(x\)|y)\s*=\s*([0-9xXpiPIeE+*/^(). \-−×÷π]+)(?=\s*(?:$|[,;!?]|grafi|ciz|çiz|plot|graph))/iu)?.[1]?.trim();
  return {tool:"math-studio",request,...(expression?{expression}:{})};
 }
 if(/\b(?:sinav\w*|quiz|flashcards?|bilgi kart\w*|uyarlanabilir calisma|adaptive practice)\b/.test(q)){
  return {tool:"study",request,studyMode:/\b(?:bilgi kart\w*|flashcards?)\b/.test(q)?"cards":/\b(?:uyarlanabilir|adaptive)\b/.test(q)?"adaptive":"quiz"};
 }
 if(/\b(?:ders program\w*|calisma plan\w*|study plan\w*|study schedule)\b/.test(q))return {tool:"planner",request};
 if(/\b(?:ogrenci panel\w*|kontrol panel\w*|ogrenme gecmis\w*|student dashboard|learning history)\b/.test(q))return {tool:"student-dashboard",request};
 if(/\b(?:arastir\w*|research|investigate)\b/.test(q)&&/\b(?:kaynak\w*|akademik|sources|academic)\b/.test(q)&&q.length<=200)return {tool:"research",request};
 if(/\b(?:pdf|docx|word|pptx|powerpoint|xlsx|excel|csv|txt)\b/.test(q)&&/\b(?:dosya\w*|belge\w*|sunum\w*|rapor\w*|tablo\w*|file|document|presentation|spreadsheet|report)\b/.test(q)){
  const format=/\b(?:pptx|powerpoint)\b/.test(q)?"pptx":/\b(?:xlsx|excel)\b/.test(q)?"xlsx":/\b(?:docx|word)\b/.test(q)?"docx":/\bcsv\b/.test(q)?"csv":/\btxt\b/.test(q)?"txt":"pdf";
  return {tool:"files",request,format};
 }
 return null;
}
export function encodeWorkHandoff(account:string,intent:WorkIntent|"chat",request?:string,now=Date.now()){
 if(!account||account.length>80)throw Error("account");
 const text=intent==="chat"?request?.trim():intent.request;
 if(!text||text.length>6000||text.includes("\0"))throw Error("request");
 return JSON.stringify({account,at:now,tool:intent==="chat"?"chat":intent.tool,request:text});
}
export function decodeWorkHandoff(raw:string|null,account:string,now=Date.now()):WorkIntent|{tool:"chat";request:string}|null{
 if(!raw||raw.length>30000)return null;
 try{
  const value=JSON.parse(raw);
  if(value.account!==account||!account||!Number.isSafeInteger(value.at)||value.at>now+1000||now-value.at>120000||typeof value.request!=="string"||!value.request.trim()||value.request.length>6000||value.request.includes("\0"))return null;
  if(value.tool==="chat")return {tool:"chat",request:value.request};
  if(!destinations.has(value.tool))return null;
  const intent=routeWorkRequest(value.request);
  return intent?.tool===value.tool?intent:null;
 }catch{return null}
}
