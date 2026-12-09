import type {KnowledgeMetrics,KnowledgeReason} from "../lib/core/knowledge-metrics";
const reasons:Record<KnowledgeReason,string>={consent_off:"Anlamsal arama izni kapalı",disabled:"Sunucuda anlamsal arama kapalı",missing_key:"Embedding anahtarı yapılandırılmamış",no_documents:"Bilgi bankasında belge parçası yok",document_read:"Belge okuma hatası",empty_query:"Boş sorgu",aborted:"İstek iptal edildi",catalog_unavailable:"Ücretsiz embedding modeli doğrulanamadı",index_read:"Vektör indeksi okunamadı",quota:"Embedding kotası dolu veya doğrulanamadı",embedding_provider:"Embedding sağlayıcı hatası",embedding_rate_limit:"Embedding sağlayıcı kotası veya hız sınırı",embedding_cost:"Sıfır maliyet doğrulanamadı",embedding_invalid:"Geçersiz embedding yanıtı",embedding_model:"Embedding model kimliği uyuşmuyor",embedding_shape:"Embedding yanıt biçimi veya sıra numarası geçersiz",embedding_dimensions:"Desteklenmeyen veya tutarsız vektör boyutu",embedding_values:"Embedding vektör değerleri geçersiz",index_write:"Vektör kaydedilemedi",vector_query:"Vektör sorgusu başarısız",no_matches:"Kabul edilen vektör eşleşmesi yanıta girmedi",timeout:"Vektör işlemi zaman aşımına uğradı",unavailable:"Vektör işlemi kullanılamadı"};
const modes={none:"Eşleşme yok",lexical:"Lexical (kelime tabanlı)",vector:"Vector (anlamsal)",hybrid:"Hybrid (kelime + vektör)"};
const states={not_requested:"Çalıştırılmadı",disabled:"Kapalı",fallback:"Kelime tabanlı yedeğe dönüldü",no_matches:"Yanıta vektör katkısı yok",used:"Yanıt bağlamında kullanıldı"};
const timings=[["lexicalMs","Kelime araması"],["catalogMs","Embedding kataloğu"],["indexReadMs","İndeks okuma"],["embeddingMs","Embedding"],["indexWriteMs","İndeks yazma"],["vectorQueryMs","Vektör sorgusu"],["totalMs","Toplam bilgi bankası işlemi"]] as const;
export function KnowledgeStats({metrics:m}:{metrics:KnowledgeMetrics}){
 return <div style={{marginTop:8,borderTop:"1px solid var(--line)",paddingTop:6}}>
  <strong>Knowledge Engine 4.0</strong>
  <div>Arama modu: {modes[m.mode]}</div>
  <div>Vektör motoru: {states[m.vectorStatus]}</div>
  {m.reason&&<div>Neden: {reasons[m.reason]}</div>}
  {m.indexIssue&&<div>İndeksleme uyarısı: {reasons[m.indexIssue]}</div>}
  <div>Taranan belge kaydı: {m.scanned}</div>
  {m.passagesScanned!==undefined&&<div>Taranan anlamsal pasaj: {m.passagesScanned}</div>}
  <div>Yanıta eklenen parça: {m.selected}</div>
  {m.lexicalMatches!==undefined&&<div>Kelime eşleşmesi: {m.lexicalMatches}</div>}
  {m.vectorMatches!==undefined&&<div>Geçerli vektör eşleşmesi: {m.vectorMatches}</div>}
  {m.selectedVectors!==undefined&&<div>Yanıta katkı sağlayan vektör eşleşmesi: {m.selectedVectors}</div>}
  {m.indexedBefore!==undefined&&<div>Önceden indekslenmiş güncel parça: {m.indexedBefore}</div>}
  {m.indexWritten!==undefined&&<div>Yeni/güncellenen indeks kaydı: {m.indexWritten}</div>}
  {m.rpcRows!==undefined&&<div style={{marginTop:6}}>
   <strong>Semantic Retrieval Diagnostics</strong>
   <div>Ham RPC sonucu: {m.rpcRows}</div>
   {m.rawBestSimilarity!==undefined&&<div>Filtre öncesi en yüksek benzerlik: {m.rawBestSimilarity.toFixed(4)}</div>}
   {m.vectorThreshold!==undefined&&<div>Güçlü eşleşme eşiği: {m.vectorThreshold.toFixed(3)}</div>}
   {m.lexicalThreshold!==undefined&&<div>Kelime destekli eşik: {m.lexicalThreshold.toFixed(3)}</div>}
   {m.weakThreshold!==undefined&&<div>Deneysel zayıf eşleşme eşiği: {m.weakThreshold.toFixed(3)}</div>}
   {m.weakAccepted!==undefined&&<div>Zayıf eşik ile kabul edilen: {m.weakAccepted}</div>}
   {m.lexicalSupported!==undefined&&<div>Kelime desteğiyle kabul edilen: {m.lexicalSupported}</div>}
   {m.rejectedScope!==undefined&&<div>Kapsam dışı elenen: {m.rejectedScope}</div>}
   {m.rejectedVersion!==undefined&&<div>İçerik sürümü uyuşmayan: {m.rejectedVersion}</div>}
   {m.rejectedInvalid!==undefined&&<div>Geçersiz sonuç: {m.rejectedInvalid}</div>}
   {m.rejectedLowScore!==undefined&&<div>Düşük benzerlik nedeniyle elenen: {m.rejectedLowScore}</div>}
  </div>}
  {m.bestSimilarity!==undefined&&<div>En yüksek kosinüs benzerliği: {m.bestSimilarity.toFixed(3)} <small>(doğruluk oranı değildir)</small></div>}
  {m.queryEmbeddingDimensions!==undefined&&<div>Sorgu embedding boyutu: {m.queryEmbeddingDimensions}</div>}
  {m.documentEmbeddingDimensions!==undefined&&<div>Belge embedding boyutu: {m.documentEmbeddingDimensions}</div>}
  {m.embeddingTruncated&&<div>Vektör uyumluluğu: 2048 → 1024 (prefix)</div>}
  {timings.map(([key,label])=>m[key]!==undefined?<div key={key}>{label}: {m[key]} ms</div>:null)}
  <small>Parçalar dosya sayısı değildir. Süreler örtüşebilir. Model maliyeti embedding maliyetini kapsamaz.</small>
 </div>
}
