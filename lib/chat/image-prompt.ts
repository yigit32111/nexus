/** Only recognize explicit supported dimensions or a trailing format directive.
 * Do not treat arbitrary ratios in the scene, quoted text or approximate formats as a command. */
export function chatImageSize(prompt:string):"1024x1024"|"1536x1024"|"1024x1536"{
 const match=prompt.match(/(?:^|[\n;,]\s*|\s)(?:en[ -]boy oran[ıi]|boyut|format|aspect ratio|size)\s*[:=]?\s*(3\s*:\s*2|2\s*:\s*3|1\s*:\s*1|1536\s*[x×]\s*1024|1024\s*[x×]\s*1536|1024\s*[x×]\s*1024)\s*[.!]?\s*$/iu);
 const value=match?.[1].replace(/\s/g,"").replace("×","x").toLowerCase();
 if(value==="3:2"||value==="1536x1024")return "1536x1024";
 if(value==="2:3"||value==="1024x1536")return "1024x1536";
 return "1024x1024";
}
