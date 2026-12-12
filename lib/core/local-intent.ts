/** Only use spelling hints for local task classification. Never rewrite a user's
 * message, authorize an external lookup, or infer a tool/transaction from them. */
export const foldIntent=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");

function near(a:string,b:string){
 if(a===b)return true;
 if(a.length<4||Math.abs(a.length-b.length)>1||a[0]!==b[0])return false;
 let i=1;
 while(i<a.length&&a[i]===b[i])i++;
 if(a.length!==b.length)return a.slice(i+Number(a.length>b.length))===b.slice(i+Number(a.length<b.length));
 return a.slice(i+1)===b.slice(i+1)||
  a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2);
}
const implementsTask=/\b(?:yaz\w*|kur|ure[t]?|hazirla\w*|olustur\w*|duzelt\w*|gelistir\w*|hata\w*)\b/u;
export function spellingHint(folded:string){
 const words=folded.match(/[a-z]{4,18}/gu)?.slice(0,36)??[];
 if(implementsTask.test(folded)&&words.some(w=>["fonksiyon","python","typescript","javascript","algoritma"].some(t=>near(w,t))))return "code";
 if(/\d/u.test(folded)&&words.some(w=>near(w,"hesapla")||near(w,"denklem")))return "reasoning";
 return undefined;
}

export function directTextTask(q:string){
 if(q.length>600)return false;
 // Accept an explicit transformation and a delimited operand, not a follow-up.
 const sep=q.indexOf(":");
 if(sep>0&&sep<=90&&q.slice(sep+1).trim()){
  const instruction=q.slice(0,sep).trim();
  if(/^(?:yazim (?:hatalarini|yanlislarini)|imlayi) duzelt(?:,? (?:yalnizca|sadece) duzeltilmis (?:cumleyi|metni) (?:ver|yaz))?$/u.test(instruction))return "transform";
  // Dispatch to the answer model without evaluating or executing the expression.
  if(/^(?:su |bu )?python (?:ifadesinin|kodunun) ciktisini (?:tek satirda )?(?:yaz|ver)(?:,? aciklama yazma)?$/u.test(instruction)
    &&/^print\([\w +*/%.,()\-]+\)$/u.test(q.slice(sep+1).trim()))return "code";
  const verb=q.slice(0,sep).replace(/^(?:lutfen |sunu |bu metni |kisaca )+/u,"").trim();
  if(near(verb,"ozetle")||near(verb,"kisalt"))return "transform";
  const translation=verb.match(/^(?:turkceye|ingilizceye|almancaya|fransizcaya) ([a-z]+)$/u);
  if(translation&&near(translation[1],"cevir"))return "transform";
 }
 const math=q.replace(/^lutfen /u,"").replace(/[.!? ]+$/u,"");
 const pair=math.match(/^(?:([a-z]+)[: ]+)?(\d{1,9}([.,]\d{1,4})?)\s*([+×*÷/%−-])\s*(\d{1,9}([.,]\d{1,4})?)(?: +([a-z]+))?$/u);
 if(pair&&!(pair[1]&&pair[7])&&near(pair[1]||pair[7]||"hesapla","hesapla"))return "arithmetic";
 if(/^(?:denklemi coz[: ]+)?\d{0,5}x\s*[+-]\s*\d{1,6}\s*=\s*\d{1,6}(?: +x (?:kac|nedir))?$/u.test(math))return "equation";
 return undefined;
}
