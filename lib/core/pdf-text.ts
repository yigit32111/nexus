import {WorkGate} from "./work-gate.ts";
export const PDF_PAGE_LIMIT = 50;
const runtime=globalThis as typeof globalThis&{__nexusPdfParseGateV1?:WorkGate};
// Both authenticated chat and Gem uploads share the same process-local limit.
const pdfGate=runtime.__nexusPdfParseGateV1??=new WorkGate(2);

export type ExtractedPdf = {text:string;pages:{number:number;text:string;ocr?:true}[];totalPages:number};
export async function extractPdfPages(buffer: Uint8Array,pageLimit=PDF_PAGE_LIMIT): Promise<ExtractedPdf> {
  if(!Number.isSafeInteger(pageLimit)||pageLimit<1||pageLimit>PDF_PAGE_LIMIT)throw new RangeError("Invalid PDF page limit");
  return pdfGate.run(async()=>{
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: Uint8Array.from(buffer), isEvalSupported: false });
    try {
      const result = await parser.getText({ first: pageLimit, pageJoiner: "\n\n" });
      if(!Number.isSafeInteger(result.total)||result.total<1||result.pages.length>pageLimit)throw Error("Invalid PDF page metadata");
      const seen=new Set<number>();
      const pages=result.pages.map(p=>{
        if(!Number.isSafeInteger(p.num)||p.num<1||p.num>Math.min(result.total,pageLimit)||seen.has(p.num)||typeof p.text!=="string")throw Error("Invalid PDF page metadata");
        seen.add(p.num);
        return {number:p.num,text:p.text.trim()};
      }).sort((a,b)=>a.number-b.number);
      return {text:result.text.trim(),pages,totalPages:result.total};
    } finally {
      await parser.destroy();
    }
  });
}

// Preserve the existing plain-text API for Gems and public PDF links.
export async function extractPdfText(buffer:Uint8Array,pageLimit=PDF_PAGE_LIMIT):Promise<string>{
 return (await extractPdfPages(buffer,pageLimit)).text;
}
