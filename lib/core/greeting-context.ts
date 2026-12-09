/** Narrow context isolation for greetings; never discard context on a substantive follow-up. */
export function standaloneGreeting(query:string){
 if(query.length>100||/[\r\n\x00-\x1f]/u.test(query))return false;
 const q=query.trim().toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 return /^(?:(?:merhaba|selam|selamlar|gunaydin|iyi aksamlar|iyi geceler)(?:[ ,]+(?:aga|abi|kanka|dostum|arkadas))?|(?:hello|hi|hey)(?:[ ,]+(?:there|mate|bro))?)[?.! ]*$/u.test(q);
}
export function isolateGreeting(query:string,scope:{attachments:boolean;comparison:boolean;live:boolean;project:boolean;gem:boolean;custom:boolean;web:boolean;deep:boolean;lastUser:boolean}){
 return standaloneGreeting(query)&&scope.lastUser&&!scope.attachments&&!scope.comparison&&!scope.live&&!scope.project&&!scope.gem&&!scope.custom&&!scope.web&&!scope.deep;
}
export const GREETING_INSTRUCTION="Kullanıcının son mesajı yalnızca bir selamlaşma. Aynı dilde doğal ve kısa bir selamla karşılık ver. Önceki sorunlar, sohbetler veya varsayılan kişisel bilgiler hakkında soru sorma. Kullanıcı bir konu belirtmedikçe konu uydurma. Bazen selamlaşmanın kendisiyle doğrudan ilgili, güvenilir ve kısa bir bilgi ekleyebilirsin; bunu alışkanlık haline getirme ve doğal karşılamayı ön planda tut.";

/** The planner sees only the latest message, not custom instructions or project context.
 * A standalone greeting needs no classifier; keep all ordinary completion context intact.
 * Explicit web remains handled by the deterministic research path. */
export function skipGreetingPlanner(query:string,scope:{attachments:boolean;comparison:boolean;live:boolean;deep:boolean;lastUser:boolean}){
 return standaloneGreeting(query)&&scope.lastUser&&!scope.attachments&&!scope.comparison&&!scope.live&&!scope.deep;
}

/** Exact questions about the assistant's well-being, not contextual tasks. */
export function standaloneCheckIn(query:string){
 if(typeof query!=="string"||query.length>100||/[\r\n\x00-\x1f]/u.test(query))return false;
 const q=query.trim().toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 return /^(?:nasilsin|naber|ne haber|sen nasilsin|how are you|how are you doing|wie geht es dir|wie geht's dir)[?.! ]*$/u.test(q);
}
type GreetingScope=Parameters<typeof isolateGreeting>[1];
/** Preserve earlier substantive work; isolate only a bounded ordinary exchange. */
export function isolateCheckIn(query:string,scope:GreetingScope,turns:readonly {role:string;content:unknown}[]){
 if(!standaloneCheckIn(query)||!isolateGreeting("selam",scope)||!turns.length||turns.length>8||turns.at(-1)?.role!=="user"||turns.at(-1)?.content!==query)return false;
 return turns.slice(0,-1).every(t=>typeof t.content==="string"&&(t.role==="assistant"?t.content.length<=400:t.role==="user"&&(standaloneGreeting(t.content)||standaloneCheckIn(t.content))));
}
export const CHECK_IN_INSTRUCTION="Hal hatır sorusunu aynı dilde kısa ve doğal yanıtla. İnsan gibi bir bedenin, duyguların veya yaşantın olduğunu iddia etme. İlgisiz geçmişi açma.";
