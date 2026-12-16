import type {PdfText,selectPdfContext} from "../core/pdf-context.ts";
/** Format only bounded PDF coverage metadata, never extracted document text. */
export function pdfContextNotice(pdfs:readonly PdfText[],context:ReturnType<typeof selectPdfContext>,pageLimit:number){
 const count=context.totalBlocks
  ?`${context.totalBlocks} metin bloğundan ${context.selectedBlocks} tanesi modele gönderildi.`
  :"PDF’de okunabilir metin bulunamadı.";
 const extraction=context.limitedExtraction?" Çok uzun sayfa metinleri de sınırlandırıldı.":"";
 const coverage=context.pageCoverage.map((p,i)=>`#${pdfs[i].attachmentNumber??i+1}: ${p.parsedPages??"?"}/${p.totalPages??"?"} sayfa okundu, ${p.selectedPages} sayfadan alıntı seçildi`).join("; ");
 let ocrCount=0,blankCount=0;
 for(const doc of pdfs)for(const page of doc.pages??[]){
  if(page.ocr)ocrCount++;
  if(!page.text.trim())blankCount++;
 }
 return encodeURIComponent(`Her PDF’nin ilk ${pageLimit} sayfasına kadar bakıldı. ${count}${extraction} ${coverage}. OCR: ${ocrCount} sayfa; metin çıkarılamayan ${blankCount} sayfa.`);
}
