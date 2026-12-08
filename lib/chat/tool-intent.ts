/** Deliberate local dispatch for paid image creation, never a general-purpose classifier.
 * Only the current explicitly submitted text is examined. Uncertain requests stay in chat.
 */
export function imageCreationPrompt(raw:unknown):string|null{
 if(typeof raw!=="string")return null;
 const text=raw.trim();if(!text)return null;
 const command=text.match(/^\/(?:ciz|çiz|imagine|image)\s+([\s\S]+)$/iu);
 if(command)return command[1].trim()||null;
 if(text.length>4000||/[\u0000-\u001f\u007f]/u.test(text))return null;
 const q=text.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").trim();
 // No inference call or charge for examples, discussions, instructions, retrieval, edits or compound research.
 if(/["“”«»\x60]/u.test(q)||/\b(?:nasil|neden|nedir|ne demek|ornek|prompt|istem|komut|kod\w*|html|svg|ascii|python|javascript|typescript|oyun\w*|uygulama\w*|web sitesi|grafik\w*|denklem\w*|tablo\w*|dosya\w*|belge\w*|video\w*|animasyon\w*|arastir\w*|internette|webde|bul|goster|indir|incele|analiz\w*|duzenle|degistir|kaldir|cizme|uretme|olusturma|yapma|dont|do not|without|how to|explain|tutorial|example|find|search|edit|modify|code)\b/u.test(q))return null;
 const visual=/\b(?:gorsel\w*|resim\w*|fotograf\w*|illustrasyon\w*|cizim\w*|poster\w*|afis\w*|logo\w*|wallpaper|image|picture|photo|illustration|drawing|artwork)\b/u;
 const verb=/\b(?:ciz|cizer misin|cizebilir misin|uret|uretir misin|uretebilir misin|olustur|olusturur musun|olusturabilir misin|yap|yapar misin|yapabilir misin|draw|generate|create|make)\b/u;
 const end=/\b(?:ciz|cizer misin|cizebilir misin|uret|uretir misin|uretebilir misin|olustur|olusturur musun|olusturabilir misin|yap|yapar misin|yapabilir misin)(?: lutfen)?[.!? ]*$/u;
 const subject=/\b(?:kus\w*|kedi\w*|kopek\w*|ejderha\w*|at\w*|balik\w*|kaplan\w*|aslan\w*|robot\w*|manzara\w*|orman\w*|dag\w*|sahil\w*|araba\w*|ev\w*|cicek\w*|portre\w*|sehir\w*|gezegen\w*|uzay gemisi|karakter\w*|bird|cat|dog|dragon|landscape|portrait|robot)\b/u;
 if(visual.test(q)&&verb.test(q))return text;
 if(end.test(q)&&(/\b(?:ciz|cizer misin|cizebilir misin)(?: lutfen)?[.!? ]*$/u.test(q)||subject.test(q)))return text;
 if(/^(?:please )?(?:draw|generate|create|make) (?:a |an |the )?/.test(q)&&subject.test(q))return text;
 return null;
}
