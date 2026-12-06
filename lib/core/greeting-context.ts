/** Narrow context isolation for greetings; never discard context on a substantive follow-up. */
export function standaloneGreeting(query:string){
 const q=query.trim().toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 return /^(?:merhaba|selam|selamlar|gunaydin|iyi aksamlar|iyi geceler|hello|hi|hey)[?.! ]*$/u.test(q);
}
export function isolateGreeting(query:string,scope:{attachments:boolean;comparison:boolean;live:boolean;project:boolean;gem:boolean;custom:boolean;web:boolean;deep:boolean;lastUser:boolean}){
 return standaloneGreeting(query)&&scope.lastUser&&!scope.attachments&&!scope.comparison&&!scope.live&&!scope.project&&!scope.gem&&!scope.custom&&!scope.web&&!scope.deep;
}
export const GREETING_INSTRUCTION="Kullanıcının son mesajı yalnızca bir selamlaşma. Aynı dilde doğal ve kısa bir selamla karşılık ver. Önceki sorunlar, sohbetler veya varsayılan kişisel bilgiler hakkında soru sorma. Kullanıcı bir konu belirtmedikçe konu uydurma. Bazen selamlaşmanın kendisiyle doğrudan ilgili, güvenilir ve kısa bir bilgi ekleyebilirsin; bunu alışkanlık haline getirme ve doğal karşılamayı ön planda tut.";
