import {parseClipTimeline,type ClipReference} from "./clip-timeline.ts";
import {decodedBase64Length,isCanonicalBase64} from "./attachment-base64.ts";
import {parseNativeClip,MAX_NATIVE_CLIP_BYTES,type NativeClipPart} from "./clip-input.ts";
import {pptxPreview} from "./pptx-preview.ts";
import {xlsxPreview} from "./xlsx-preview.ts";
import {docxPreview} from "./docx-preview.ts";
import {csvPreview} from "./csv-preview.ts";
import {WorkCapacityError} from "./work-gate.ts";
import type {ExtractedPdf} from "./pdf-text.ts";
import type {PdfText} from "./pdf-context.ts";
export type Attachment = {name:string;type:string;dataUrl:string;clipTimeline?:unknown};
export type ImagePart={type:"image_url";image_url:{url:string}};
export const MAX_ATTACHMENTS=4;
export const MAX_TEXT_LENGTH=40000;
const MAX_PDF_SIZE=8*1024*1024;
const MAX_TEXT_SIZE=2*1024*1024;
const MAX_IMAGE_SIZE=5*1024*1024;
const IMAGE_TYPES=["image/jpeg","image/png","image/webp"];
const invalid=(error:string,status=400)=>({ok:false as const,error,status});
function validImage(type: string, buffer: Buffer) {
  if (type === "image/jpeg")
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (type === "image/png")
    return (
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    );
  if (type === "image/webp")
    return (
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  return false;
}


export async function prepareChatAttachments(attachments:readonly Attachment[],extractPdf:(buffer:Buffer)=>Promise<string|ExtractedPdf>,onChartBars?:(bars:{label:string;value:number}[])=>void){
 if(attachments.length>MAX_ATTACHMENTS)return invalid(`Bir mesajda en fazla ${MAX_ATTACHMENTS} dosya ekleyebilirsin.`);
    const imageParts: ImagePart[] = [];
    const nativeClips:NativeClipPart[]=[];
    const extractedTexts: string[] = [];
    const pdfs: PdfText[] = [];
    const clipReferences: ClipReference[] = [];

    for (const [attachmentIndex,file] of attachments.entries()) {
      if (
        !file ||
        typeof file.name !== "string" ||
        typeof file.type !== "string" ||
        typeof file.dataUrl !== "string"
      ) {
        return invalid("Dosya bilgileri okunamadı. Dosyayı tekrar ekle.");
      }
      if (!file.name.trim() || file.name.length > 180) return invalid("Dosya adı geçersiz.");
      const match = file.dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/]+={0,2})$/);
      if (!match || match[1] !== file.type) return invalid(`Dosya biçimi geçersiz: ${file.name}`);
      const timeline=file.clipTimeline===undefined?null:parseClipTimeline(file.clipTimeline);
      if(file.clipTimeline!==undefined&&(!timeline||file.type!=="image/jpeg"||!file.name.endsWith(" [4 video karesi].jpg")))return invalid("Video kare bilgisi geçersiz.");
      // The regular expression above guarantees the standard Base64 alphabet
      // and at most two trailing padding characters. Check decoded size before
      // allocating a potentially oversized Buffer.
      const encoded=match[2];
      const decodedBytes=decodedBase64Length(encoded);
      if(!decodedBytes)return invalid(`Dosya boş: ${file.name}`);
      const video=file.type==="video/mp4"||file.type==="video/webm";
      if(video){
        if(attachments.length!==1||decodedBytes>MAX_NATIVE_CLIP_BYTES)return invalid("Doğrudan video için tek bir video ve en fazla 2 MB gerekir.",413);
      }else if(file.type==="application/pdf"){
        if(decodedBytes>MAX_PDF_SIZE)return invalid("PDF dosyaları en fazla 8 MB olabilir.",413);
      }else if(IMAGE_TYPES.includes(file.type)){
        if(decodedBytes>MAX_IMAGE_SIZE)return invalid("Görseller en fazla 5 MB olabilir.",413);
      }else{
        const label=({ "application/vnd.openxmlformats-officedocument.presentationml.presentation":"PPTX","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"XLSX","application/vnd.openxmlformats-officedocument.wordprocessingml.document":"DOCX","text/csv":"CSV","text/plain":"TXT"} as Record<string,string>)[file.type];
        // Explicit own-property lookup prevents inherited object keys being accepted.
        if(!["PPTX","XLSX","DOCX","CSV","TXT"].includes(label))return invalid(`Desteklenmeyen dosya türü: ${file.name}`);
        if(decodedBytes>MAX_TEXT_SIZE)return invalid(`${label} dosyaları en fazla 2 MB olabilir.`,413);
      }
      const buffer = Buffer.from(encoded, "base64");
      if (!buffer.length) return invalid(`Dosya boş: ${file.name}`);

      if(file.type==="video/mp4"||file.type==="video/webm"){
        if(attachments.length!==1||buffer.length>MAX_NATIVE_CLIP_BYTES)return invalid("Doğrudan video için tek bir video ve en fazla 2 MB gerekir.",413);
        const part=parseNativeClip(file.type,match[2],buffer);
        if(!part)return invalid("Video dosyası geçersiz.");
        nativeClips.push(part);
      } else if (file.type === "application/pdf") {
        if (buffer.length > MAX_PDF_SIZE) return invalid("PDF dosyaları en fazla 8 MB olabilir.", 413);
        if (buffer.subarray(0, 5).toString() !== "%PDF-") {
          return invalid("Geçerli bir PDF dosyası değil.");
        }
        try {
          const result = await extractPdf(buffer);
          pdfs.push(typeof result==="string"?{name:file.name,text:result}:{name:file.name,...result,attachmentNumber:attachmentIndex+1});
        } catch (error) {
          if(error instanceof WorkCapacityError)return invalid("PDF işleme kapasitesi dolu. Biraz sonra tekrar dene.",503);
          console.error("NEXUS PDF ERROR");
          return invalid(`PDF okunamadı: ${file.name}`, 422);
        }
      } else if (file.type === "application/vnd.openxmlformats-officedocument.presentationml.presentation") {
        if (buffer.length > MAX_TEXT_SIZE) return invalid("PPTX dosyaları en fazla 2 MB olabilir.", 413);
        try {
          extractedTexts.push(`POWERPOINT DOSYASI: ${file.name}\n${pptxPreview(buffer)}`);
        } catch {
          return invalid(`PPTX okunamadı veya güvenli açma sınırını aştı: ${file.name}`, 422);
        }
      } else if (file.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
        if (buffer.length > MAX_TEXT_SIZE) return invalid("XLSX dosyaları en fazla 2 MB olabilir.", 413);
        try {
          extractedTexts.push(`EXCEL DOSYASI: ${file.name}\n${xlsxPreview(buffer,onChartBars)}`);
        } catch {
          return invalid(`XLSX okunamadı veya güvenli açma sınırını aştı: ${file.name}`, 422);
        }
      } else if (file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
        if (buffer.length > MAX_TEXT_SIZE) return invalid("DOCX dosyaları en fazla 2 MB olabilir.", 413);
        try {
          extractedTexts.push(`WORD DOSYASI: ${file.name}\n${docxPreview(buffer)}`);
        } catch {
          return invalid(`DOCX okunamadı veya güvenli açma sınırını aştı: ${file.name}`, 422);
        }
      } else if (file.type === "text/csv") {
        if (buffer.length > MAX_TEXT_SIZE) return invalid("CSV dosyaları en fazla 2 MB olabilir.", 413);
        try {
          const preview = csvPreview(buffer,onChartBars);
          extractedTexts.push(`CSV DOSYASI: ${file.name}\n${preview}`);
        } catch {
          return invalid(`CSV okunamadı (UTF-8, virgül veya noktalı virgül ayracı gerekli): ${file.name}`, 422);
        }
      } else if (file.type === "text/plain") {
        if (buffer.length > MAX_TEXT_SIZE) return invalid("TXT dosyaları en fazla 2 MB olabilir.", 413);
        extractedTexts.push(
          `METİN DOSYASI: ${file.name}\n${buffer.toString("utf8").slice(0, MAX_TEXT_LENGTH)}`
        );
      } else if (IMAGE_TYPES.includes(file.type)) {
        if (buffer.length > MAX_IMAGE_SIZE) return invalid("Görseller en fazla 5 MB olabilir.", 413);
        if (!validImage(file.type, buffer)) {
          return invalid(`Görsel dosyası bozuk veya geçersiz: ${file.name}`);
        }
        if(file.name.endsWith(" [4 video karesi].jpg"))extractedTexts.push("Video kare örneklemesi: Ekli JPEG, zaman damgalı dört örnek kare olarak etiketlenmiştir. Kare seçimi kaba görünüm değişimlerine dayanabilir; bu, sahne geçişlerini kesin olarak saptamaz. Bu bir tam video veya ses kaydı değildir. Yalnızca görünen kareleri yorumla; aradaki olayları, hareketi, sesi veya konuşmayı doğrulanmış gibi sunma.");
        if(timeline)clipReferences.push({attachment:attachmentIndex+1,image:imageParts.length+1,timeline});
        imageParts.push({
          type: "image_url",
          image_url: { url: `data:${file.type};base64,${isCanonicalBase64(encoded,buffer.length)?encoded:buffer.toString("base64")}` },
        });
      } else {
        return invalid(`Desteklenmeyen dosya türü: ${file.name}`);
      }
    }


 return {ok:true as const,imageParts,extractedTexts,pdfs,nativeClips,clipReferences};
}
