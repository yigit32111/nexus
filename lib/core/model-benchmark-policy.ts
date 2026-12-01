export const BENCHMARK_MODEL="anthropic/claude-haiku-5.5";
export const BENCHMARK_BUDGET=300000;
export const BENCHMARK_CALLS=48;
export const BENCHMARK_MAX_OUTPUT=512;
export type BenchmarkModel="auto"|typeof BENCHMARK_MODEL;
export type BenchmarkInput={model:BenchmarkModel;prompt:string};
export function parseBenchmarkInput(raw:unknown):BenchmarkInput|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const v=raw as Record<string,unknown>;
 if(Object.keys(v).length!==2||(v.model!=="auto"&&v.model!==BENCHMARK_MODEL)||typeof v.prompt!=="string")return null;
 const prompt=v.prompt.trim();
 if(!prompt||prompt.length>2400||new TextEncoder().encode(prompt).length>4096||/[\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(prompt))return null;
 return {model:v.model,prompt};
}
export function outputRate(tokens:unknown,firstMs:unknown,totalMs:unknown,estimated=false):number|undefined{
 if(estimated||typeof tokens!=="number"||!Number.isSafeInteger(tokens)||tokens<=0||typeof firstMs!=="number"||typeof totalMs!=="number"||!Number.isFinite(firstMs)||!Number.isFinite(totalMs)||firstMs<0||totalMs-firstMs<100)return undefined;
 return Math.round(tokens*10000/(totalMs-firstMs))/10;
}
export const benchmarkCases=[
 {id:"chat",prompt:"Tek cümlede fotosentezin işlevini açıkla."},
 {id:"math",prompt:"Sadece sonucu yaz: 17 × 24 + 36."},
 {id:"logic",prompt:"A, B'den uzun; C, A'dan uzun. En uzun kim? Yalnızca harfi yaz."},
 {id:"code",prompt:"Python'da bir listenin tekrar eden elemanlarını sırayı koruyarak kaldıran kısa fonksiyon yaz."},
 {id:"analysis",prompt:"Bir kütüphanede 100 kitap var. 40 roman, 30 bilim, 20 tarih ve 10 şiir. En büyük iki kategoriyi, toplam yüzdelerini ve aralarındaki farkı belirt."},
 {id:"instruction",prompt:"Sadece şu JSON nesnesini döndür, başka metin ekleme: {\"status\":\"ok\",\"count\":3}"}
] as const;
