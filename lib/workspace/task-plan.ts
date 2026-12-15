import type {WorkflowStage} from "./agent-engine";
export type TaskOutput="pdf"|"docx"|"pptx"|"txt";
export type TaskPlan={topic:string;output:TaskOutput;steps:WorkflowStage[]};
export function buildTaskPlan(request:string,language:"tr"|"en"="tr"):TaskPlan{
 const topic=request.trim();
 if(!topic||topic.length>2000||topic.includes("\0"))throw Error("task");
 const q=topic.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 const output:TaskOutput=/\b(?:pptx|powerpoint|sunum\w*|presentation)\b/.test(q)?"pptx":/\bpdf\b/.test(q)?"pdf":/\b(?:word|docx|rapor\w*|report|document|belge\w*)\b/.test(q)?"docx":"txt";
 const tr=language==="tr";
 const steps=tr?[
 "İstenen teslimatı ve hedef kitleyi belirle. Eksik verileri ve varsayımları açıkça işaretle. Kısa bir içerik planı hazırla.",
 "Planı kullanarak özgün ve anlaşılır bir taslak yaz. Verilmeyen kaynak, ölçüm veya doğrulama uydurma. Önceki aşamadaki eksikleri belirt.",
 output==="pptx"?"Taslağı denetle ve yalnızca nihai sunumu yaz: her slayt için '## Başlık' ve 1–5 kısa madde ('- madde'). En fazla 15 slayt; her madde en fazla 180 karakter.": "Taslağı tutarlılık ve açıklık açısından denetle. Yalnızca nihai belgeyi başlıklar ve paragraflarla yaz; doğrulanmamış iddiaları ve eksikleri belirt."
 ]:[
 "Identify the requested deliverable and audience. Mark missing data and assumptions. Prepare a concise outline.",
 "Write a clear original draft using the outline. Do not invent sources, measurements or verification. Identify gaps.",
 output==="pptx"?"Review the draft and return only the final slides: each slide uses '## Title' followed by 1–5 short '- bullet' lines. Maximum 15 slides, 180 characters per bullet.":"Review the draft for consistency and clarity. Return only the final document with headings and paragraphs, indicating unverified claims and gaps."
 ];
 return {topic,output,steps:steps.map(instruction=>({instruction}))};
}
export function workflowFinal(steps:readonly WorkflowStage[]):string|null{
 if(!steps.length||steps.some(s=>typeof s.reply!=="string"||!s.reply.trim()))return null;
 return steps.at(-1)!.reply!;
}
