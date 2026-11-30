import test from "node:test";
import assert from "node:assert/strict";
import {artifactLimitError} from "../lib/workspace/cards.ts";
test("document export never silently drops excess lines",()=>{
 const rows=Array(501).fill("a").join("\n");
 for(const fmt of ["csv","xlsx","docx"])assert.match(artifactLimitError(rows,fmt),/500/);
 assert.equal(artifactLimitError(rows,"txt"),null);
 assert.equal(artifactLimitError(Array(500).fill("a").join("\n"),"docx"),null);
});
test("spreadsheet and slide limits are explicit",()=>{
 assert.match(artifactLimitError(Array(41).fill("a").join("\t"),"xlsx"),/40/);
 assert.match(artifactLimitError("a".repeat(1001),"xlsx"),/1.000/);
 assert.match(artifactLimitError("a".repeat(18001),"pptx"),/18.000/);
 assert.equal(artifactLimitError("a".repeat(18000),"pptx"),null);
});
