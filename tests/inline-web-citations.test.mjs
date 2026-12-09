import test from "node:test";
import assert from "node:assert/strict";
import {withoutInlineWebCitations} from "../lib/core/inline-web-citations.ts";
test("remove numbered source markers from web-grounded prose",()=>{
 assert.equal(withoutInlineWebCitations("Fotosentez biyokimyasal bir süreçtir [1]. Oksijen açığa çıkar [1][4]. Kloroplastlarda gerçekleşir [2].",5),"Fotosentez biyokimyasal bir süreçtir. Oksijen açığa çıkar. Kloroplastlarda gerçekleşir.");
 assert.equal(withoutInlineWebCitations("Bir sonuç [1, 2]. Diğer sonuç [3]",3),"Bir sonuç. Diğer sonuç");
});
test("preserve original user numbers, mathematical and programming syntax",()=>{
 const original="Dizi a[1]. Kod: \x60a[1]\x60. Denklem $x[1]$. [1](https://example.com) ve (2).";
 assert.equal(withoutInlineWebCitations(original,3),original);
 assert.equal(withoutInlineWebCitations("Kaynak yok [1].",0),"Kaynak yok [1].");
 assert.equal(withoutInlineWebCitations("Sayı [9].",3),"Sayı [9].");
 const code="\x60\x60\x60js\nconst a = [1];\n\x60\x60\x60";
 assert.equal(withoutInlineWebCitations(code,3),code);
});
