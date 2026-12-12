/** Select the body heading, not the indented contents index. */
export function extractRfcSection(raw:string,section:string) {
  if(!/^\d{1,3}(?:\.\d{1,3}){0,6}$/u.test(section))return null;
  const lines=raw.split(/\r?\n/u);
  const start=lines.findIndex(line=>line.startsWith(section+". ")&&line.trim().length>section.length+1);
  if(start<0)return null;
  const end=lines.findIndex((line,i)=>i>start&&/^(?:\d+(?:\.\d+)*\. +|Appendix [A-Z]\.)/u.test(line));
  return {title:lines[start].trim().slice(0,180),body:lines.slice(start,end<0?undefined:end).join("\n")};
}

export function requestedRfcSection(query:string){
  if(query.length>500)return;
  const ids=[...query.matchAll(/\brfc[ -]?([1-9]\d{0,4})\b/giu)];
  const sections=[...query.matchAll(/(?:\bsection|\bb[oö]l[uü]m|§)\s*(\d{1,3}(?:\.\d{1,3}){0,6})(?!\d|\.\d)/giu)];
  if(ids.length===1&&sections.length===1)return {number:ids[0][1],section:sections[0][1]};
}

/** This is a narrow structural check, never an entailment score. */
export function conflictsWithRfcStatus(query:string,answer:string,rows:readonly {url:string;excerpt?:string;title?:string}[]){
  const request=requestedRfcSection(query);
  if(!request||!/(?:status code|durum kod)/iu.test(query))return false;
  const claims=answer.replace(/\b(?:rfc|section|bölüm)\s+[\d.]+/giu,"").match(/\b[1-5]\d\d\b/gu);
  if(!claims)return false;
  const row=rows.find(s=>s.url==="https://www.rfc-editor.org/rfc/rfc"+request.number+".txt");
  const prefix=request.section+". ";
  if(!row?.excerpt?.startsWith(prefix))return true;
  const title=row.title?.split(" · ").at(-1);
  if(!title?.startsWith(prefix))return true;
  const status=title.slice(prefix.length).trim().match(/^([1-5]\d\d)\s+(.+)$/u);
  if(!status||!row.excerpt.startsWith(prefix+status[1]+" ")||claims.some(c=>c!==status[1]))return true;
  const plain=answer.replace(/[*_\x60]/gu,"");
  // For a code followed by an explicit English label, also check the label.
  const named=plain.match(/\b[1-5]\d\d\s*(?:[-–—:]\s*|\(\s*|\s+)([A-Z][A-Za-z'-]*(?: [A-Z][A-Za-z'-]*){0,7})/u);
  return !!named&&named[1].includes(" ")&&named[1].toLowerCase()!==status[2].toLowerCase();
}
