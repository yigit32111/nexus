import test from "node:test";
import assert from "node:assert/strict";
import {validatePythonDataFile,validPythonPlot,dataAnalysisSource,assembleNotebook,PYTHON_FILE_LIMIT,PYTHON_PLOT_LIMIT} from "../lib/workspace/python-data.ts";
test("only bounded CSV or XLSX data enters the virtual filesystem",()=>{
 assert.equal(validatePythonDataFile({name:"data.csv",bytes:new Uint8Array([65,44,66])}),true);
 assert.equal(validatePythonDataFile({name:"data.xlsx",bytes:new Uint8Array([80,75,3,4,0])}),true);
 for(const bad of [null,{name:"../data.csv",bytes:new Uint8Array([1])},{name:"data.xlsx",bytes:new Uint8Array([1])},{name:"data.csv",bytes:new Uint8Array()},{name:"data.csv",bytes:new Uint8Array(PYTHON_FILE_LIMIT+1)}])assert.equal(validatePythonDataFile(bad),false);
 assert.match(dataAnalysisSource("data.xlsx"),/engine="calamine"/);
 assert.match(dataAnalysisSource("data.csv"),/read_csv\("\/data\/data.csv"\)/);
});
test("PNG output validates signature, dimensions and byte limit",()=>{
 const png=new Uint8Array(33);png.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
 const view=new DataView(png.buffer);view.setUint32(16,800);view.setUint32(20,500);
 assert.equal(validPythonPlot(png),true);
 view.setUint32(16,1601);assert.equal(validPythonPlot(png),false);
 assert.equal(validPythonPlot(new Uint8Array(PYTHON_PLOT_LIMIT+1)),false);
 assert.equal(validPythonPlot("<svg></svg>"),false);
});
test("notebook assembles ordered cells and rejects unbounded or invalid source",()=>{
 assert.equal(assembleNotebook(["x = 6","print(x * 7)"]),"# %% Cell 1\nx = 6\n\n# %% Cell 2\nprint(x * 7)");
 for(const bad of [[],Array(13).fill("x"),["x".repeat(12000)],["a\0b"]])assert.throws(()=>assembleNotebook(bad));
});
