import test from "node:test";
import assert from "node:assert/strict";
import {parseStructuredMath} from "../lib/workspace/math-structure.ts";
import {displayMathInProse} from "../lib/workspace/math-display.ts";
const tags=node=>node?[node.tag,...(node.children??[]).flatMap(tags)]:[];
test("nested fractions, roots and exponents are structured without flattening",()=>{
 const raw="\\frac{x^2+\\sqrt{9}}{\\frac{1}{2}}";
 const tree=parseStructuredMath(raw);
 assert.ok(tree);
 assert.equal(tags(tree).filter(t=>t==="mfrac").length,2);
 assert.ok(tags(tree).includes("msqrt"));assert.ok(tags(tree).includes("msup"));
 assert.equal(displayMathInProse("\\["+raw+"\\]",true).trim(),"\\["+raw+"\\]");
 assert.equal(displayMathInProse("\\("+raw+"\\)",true),"\\("+raw+"\\)");
});
test("indexed roots and combined subscripts remain structured",()=>{
 assert.ok(tags(parseStructuredMath("\\sqrt[3]{x_1^2}")).includes("mroot"));
 assert.ok(tags(parseStructuredMath("\\sqrt[3]{x_1^2}")).includes("msubsup"));
});
test("parser rejects unknown syntax, injection and excessive nesting",()=>{
 for(const raw of ["\\frac{1}{2","\\sqrt{\\href{https://example.com}{x}}","\\sqrt{<script>alert(1)</script>}","\\sqrt{"+ "{".repeat(20)+"x"+"}".repeat(20)+"}","\\sqrt{"+"x".repeat(501)+"}"])assert.equal(parseStructuredMath(raw),null);
 assert.equal(parseStructuredMath("x^2+1"),null);
 assert.equal(displayMathInProse("\\[6CO_2 \\rightarrow C_6H_{12}O_6\\]",true).trim(),"6CO₂ → C₆H₁₂O₆");
});

test("markup-like input is rejected without disabling ordinary comparison operators",()=>{
 for(const raw of ["\\sqrt{<img src=x>}","\\frac{<svg/>}{2}","\\sqrt{<!--x-->}","\\sqrt{\\text{<b>text</b>}}"])assert.equal(parseStructuredMath(raw),null);
 assert.ok(parseStructuredMath("\\frac{x<y}{2}"));
 assert.ok(parseStructuredMath("\\sqrt{x>1}"));
});
