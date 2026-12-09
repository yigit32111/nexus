import test from "node:test";
import assert from "node:assert/strict";
import {displayMathInProse,readableFormula} from "../lib/workspace/math-display.ts";
test("reported photosynthesis formula displays arrows and subscripts",()=>{
 const raw="\\\\[\n6CO_2 + 6H_2O + \\text{ışık} \\rightarrow C_6H\\_{12}O_6 + 6O_2\n\\\\]";
 assert.equal(displayMathInProse(raw).trim(),"6CO₂ + 6H₂O + ışık → C₆H₁₂O₆ + 6O₂");
});
test("common math, inline delimiters and unknown commands",()=>{
 assert.equal(displayMathInProse("Sonuç: \\(x^2 \\leq 9\\)"),"Sonuç: x² ≤ 9");
 assert.equal(displayMathInProse("$$a_{12} + b^3$$").trim(),"a₁₂ + b³");
 assert.equal(readableFormula("\\frac{1}{2} + \\sqrt{9}"),"(1)/(2) + √(9)");
 assert.equal(readableFormula("\\unknown{x}"),"\\unknown{x}");
});
test("preserves literal code, links, prices and unfinished math",()=>{
 for(const s of ["`\\(x^2\\)`","[\\(x^2\\)](https://example.com)","$5 and $10","\\[x^2"])assert.equal(displayMathInProse(s),s);
});

test("bare reaction arrows preserve conditions and literal code",()=>{
 const raw="6CO₂ + 6H₂O \\xrightarrow{ışık, klorofil} C₆H₁₂O₆ + 6O₂";
 for(const structured of [false,true]){
  assert.equal(displayMathInProse(raw,structured),"6CO₂ + 6H₂O → (ışık, klorofil) C₆H₁₂O₆ + 6O₂");
  assert.equal(displayMathInProse("\\["+raw+"\\]",structured).trim(),"6CO₂ + 6H₂O → (ışık, klorofil) C₆H₁₂O₆ + 6O₂");
  assert.equal(displayMathInProse("`"+raw+"`",structured),"`"+raw+"`");
  assert.equal(displayMathInProse("A \\xleftarrow{\\text{ısı}} B",structured),"A ← (ısı) B");
 }
 assert.equal(displayMathInProse("\\xrightarrow{incomplete"),"\\xrightarrow{incomplete");
});
