import {APP_VERSION} from "./app-version.ts";
import {EMBEDDING_MODEL,EMBEDDING_DIMENSIONS,parsePersistentEmbeddings} from "./embedding-compat.ts";
import {passageScope,rankPassageHits} from "./passage-retrieval.ts";
import {cosine} from "./semantic-retrieval.ts";

export {APP_VERSION as DIAGNOSTIC_VERSION};
/** Fixed, fictional examples. Never read user documents or accept externally supplied test prompts. */
export const diagnosticDocs=[
 {id:"budget",fileName:"budget-fixture.txt",content:"LUMEN şirketinin yıllık araştırma bütçesi 17 milyon TL'dir."},
 {id:"energy",fileName:"energy-fixture.txt",content:"Güneş panelleri ışık enerjisini elektrik enerjisine dönüştürür."},
 {id:"travel",fileName:"travel-fixture.txt",content:"Ankara tren garında biletler gişeden alınabilir."},
 {id:"library",fileName:"library-fixture.txt",content:"Kütüphaneden ödünç alınan kitaplar iki hafta içinde iade edilmelidir."}
] as const;
export const diagnosticQueries=[
 {id:"exact_budget",query:"LUMEN şirketinin yıllık araştırma bütçesi 17 milyon TL'dir.",expected:"budget"},
 {id:"paraphrase_budget",query:"Bilimsel geliştirme faaliyetlerine senelik ne kadar kaynak ayrılıyor?",expected:"budget"},
 {id:"paraphrase_energy",query:"Fotovoltaik cihazlar ne tür bir enerji üretir?",expected:"energy"},
 {id:"paraphrase_library",query:"Ödünç eserlerin geri verilme süresi nedir?",expected:"library"},
 {id:"unrelated_astronomy",query:"Jüpiter gezegeninin kaç uydusu vardır?",expected:null},
 {id:"unrelated_cooking",query:"Domates çorbası nasıl pişirilir?",expected:null}
] as const;
export function evaluateDiagnosticVectors(docVectors:readonly number[][],queryVectors:readonly number[][]){
 const scope=passageScope(diagnosticDocs);
 if(scope.length!==docVectors.length||queryVectors.length!==diagnosticQueries.length)throw new Error("fixture_shape");
 return diagnosticQueries.map((q,i)=>{
  const rows=scope.map((p,j)=>({doc_id:p.id,content_hash:p.hash,similarity:cosine(queryVectors[i],docVectors[j])}));
  const {accepted,diagnostics}=rankPassageHits(q.query,rows,scope);
  const top=accepted[0]?.doc.id??null;
  return {id:q.id,expected:q.expected,actual:top,pass:top===q.expected,acceptedCount:accepted.length,rawSimilarity:diagnostics.rawBestSimilarity??null};
 });
}
export function embeddingFixture(){
 const vector=Array.from({length:EMBEDDING_DIMENSIONS},(_,i)=>i%2?0.1:-0.1);
 const payload={model:EMBEDDING_MODEL,usage:{cost:0},data:[{index:0,embedding:vector}]};
 const good=parsePersistentEmbeddings(payload,1);
 return {mode:"synthetic_fixture",model:EMBEDDING_MODEL,checks:[
 {name:"valid_1024",pass:good.ok&&good.vectors[0].length===1024},
 {name:"nonzero_cost_rejected",pass:!parsePersistentEmbeddings({...payload,usage:{cost:1}},1).ok},
 {name:"wrong_model_rejected",pass:!parsePersistentEmbeddings({...payload,model:"wrong"},1).ok},
 {name:"zero_vector_rejected",pass:!parsePersistentEmbeddings({...payload,data:[{index:0,embedding:Array(1024).fill(0)}]},1).ok}
 ]};
}
export function retrievalFixture(){
 const scope=passageScope(diagnosticDocs);
 const p=scope.find(x=>x.id==="budget")!;
 const row=(similarity:number)=>({doc_id:p.id,content_hash:p.hash,similarity});
 const cases=[
 {name:"exact_recorded_score",query:diagnosticQueries[0].query,rows:[row(0.4126)],expected:1},
 {name:"paraphrase_recorded_score",query:diagnosticQueries[1].query,rows:[row(0.2449)],expected:1},
 {name:"unrelated_recorded_score",query:diagnosticQueries[4].query,rows:[row(0.1982)],expected:0},
 {name:"foreign_document_rejected",query:diagnosticQueries[0].query,rows:[{...row(0.99),doc_id:"foreign"}],expected:0},
 {name:"stale_content_rejected",query:diagnosticQueries[0].query,rows:[{...row(0.99),content_hash:"stale"}],expected:0}
 ];
 return {mode:"synthetic_fixture",checks:cases.map(c=>({name:c.name,pass:rankPassageHits(c.query,c.rows,scope).accepted.length===c.expected}))};
}
export function diagnosticFixtureReport(){
 const embedding=embeddingFixture(),retrieval=retrievalFixture();
 const checks=[...embedding.checks,...retrieval.checks];
 return {mode:"synthetic_fixture",version:APP_VERSION,passed:checks.filter(x=>x.pass).length,total:checks.length,embedding,retrieval,liveProviderTested:false,liveDatabaseTested:false};
}
