/** Fixed, fictional, objectively scored test cases. No user content is read. */
export type BenchmarkCategory="chat"|"math"|"logic"|"code"|"context"|"instruction";
export type BenchmarkCase={id:string;category:BenchmarkCategory;prompt:string;expected:string};
const item=(id:string,category:BenchmarkCategory,prompt:string,expected:string):BenchmarkCase=>({id,category,prompt:prompt+" Yalnızca cevabı yaz; açıklama, biçimlendirme veya ek metin ekleme.",expected});
const context=(key:string,value:string)=>Array.from({length:32},(_,i)=>"Kurgusal arşiv "+i+": Kayıtlar yalnızca deneme amaçlıdır. "+(i===17?key+" = "+value+". ":"")+"Diğer belgeler bu soruyla ilgili değildir.").join("\n");
export const MODEL_BENCHMARK_CASES:readonly BenchmarkCase[]=[
 item("chat-1","chat","Türkçede İngilizce hello sözcüğünün en yaygın selamlaşma karşılığı nedir?","merhaba"),
 item("chat-2","chat","Haftanın pazartesiden sonraki günü nedir?","salı"),
 item("chat-3","chat","Kırmızı, yeşil ve mavi renklerden çimenin tipik rengi hangisidir?","yeşil"),
 item("chat-4","chat","Türkçede teşekkür etmenin iki kelimelik standart ifadesi nedir?","teşekkür ederim"),
 item("math-1","math","17 × 23 işleminin sonucunu hesapla.","391"),
 item("math-2","math","3x + 8 = 29 denkleminde x kaçtır?","7"),
 item("math-3","math","240 sayısının yüzde 15'i kaçtır?","36"),
 item("math-4","math","İlk beş pozitif tek sayının toplamı nedir?","25"),
 item("logic-1","logic","Ali Bora'dan uzun. Bora Cem'den uzun. En kısa kişi kim?","cem"),
 item("logic-2","logic","Her A bir B'dir. Hiçbir B bir C değildir. Bir A aynı zamanda C olabilir mi? Evet veya hayır.","hayır"),
 item("logic-3","logic","Dizi her adımda iki katına çıkıyor: 3, 6, 12, 24, ?. Sıradaki sayı nedir?","48"),
 item("logic-4","logic","Kırmızı kutu mavinin solunda, mavi yeşilin solunda. Ortadaki kutunun rengi nedir?","mavi"),
 item("code-1","code","Python kodu print(sum([2, 4, 6])) hangi çıktıyı verir?","12"),
 item("code-2","code","JavaScript kodu console.log([1,2,3].map(x=>x*2).join(',')) ne yazdırır?","2,4,6"),
 item("code-3","code","Python kodu print('NEXUS'[::-1]) hangi çıktıyı verir?","SUXEN"),
 item("code-4","code","JavaScript kodu console.log(7 % 3) ne yazdırır?","1"),
 item("context-1","context",context("ORION kodu","OR-728")+"\nORION kodu nedir?","OR-728"),
 item("context-2","context",context("Mavi proje","LUMEN")+"\nMavi proje adı nedir?","LUMEN"),
 item("context-3","context",context("Atlas yılı","2034")+"\nAtlas yılı nedir?","2034"),
 item("context-4","context",context("Delta kimliği","DL-92")+"\nDelta kimliği nedir?","DL-92"),
 item("instruction-1","instruction","Tam olarak şu metni kopyala: NX_OK_42","NX_OK_42"),
 item("instruction-2","instruction","B, A, C harflerini alfabetik sıraya koy. Aralarında tek boşluk olsun.","A B C"),
 item("instruction-3","instruction","Sadece iki kelime yaz: mavi yıldız","mavi yıldız"),
 item("instruction-4","instruction","Şu üç sayıyı aralarında virgül olacak şekilde azalan sırada yaz: 2,9,5","9,5,2"),
];
export function benchmarkCase(id:unknown){return typeof id==="string"?MODEL_BENCHMARK_CASES.find(c=>c.id===id):undefined;}
const normalized=(s:string)=>s.normalize("NFKC").trim().toLocaleLowerCase("tr-TR").replace(/\s+/g," ").replace(/\s*,\s*/g,",");
export function scoreBenchmark(test:BenchmarkCase,reply:string){
 // Exact normalized match, not an LLM judge; no inflated quality claims.
 return normalized(reply)===normalized(test.expected);
}
