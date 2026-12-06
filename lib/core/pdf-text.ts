import {WorkGate} from "./work-gate.ts";
export const PDF_PAGE_LIMIT = 50;
const runtime=globalThis as typeof globalThis&{__nexusPdfParseGateV1?:WorkGate};
// Both authenticated chat and Gem uploads share the same process-local limit.
const pdfGate=runtime.__nexusPdfParseGateV1??=new WorkGate(2);

export async function extractPdfText(buffer: Uint8Array,pageLimit=PDF_PAGE_LIMIT): Promise<string> {
  if(!Number.isSafeInteger(pageLimit)||pageLimit<1||pageLimit>PDF_PAGE_LIMIT)throw new RangeError("Invalid PDF page limit");
  return pdfGate.run(async()=>{
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: Uint8Array.from(buffer), isEvalSupported: false });
    try {
      const { text } = await parser.getText({ first: pageLimit, pageJoiner: "\n\n" });
      return text.trim();
    } finally {
      await parser.destroy();
    }
  });
}
