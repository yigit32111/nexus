import test from "node:test";
import assert from "node:assert/strict";
import {waveModel,inheritanceModel,diffusionModel} from "../lib/workspace/science-simulator.ts";
test("wave obeys speed-frequency and period relations",()=>{
 const wave=waveModel(2,1.5,3,0);
 assert.equal(wave.wavelength,2);
 assert.equal(wave.period,2/3);
 assert.equal(wave.points.length,241);
 assert.ok(wave.points.every(p=>Math.abs(p.y)<=2+1e-10));
 assert.equal(waveModel(1,3,3,0).wavelength,1);
 assert.throws(()=>waveModel(1,0,3,0));
});
test("Mendelian crossing uses the four equally likely combinations",()=>{
 assert.deepEqual(inheritanceModel("Aa","Aa").counts,{AA:1,Aa:2,aa:1});
 assert.equal(inheritanceModel("Aa","Aa").dominant,.75);
 assert.deepEqual(inheritanceModel("AA","aa").counts,{AA:0,Aa:4,aa:0});
 assert.equal(inheritanceModel("aa","aa").recessive,1);
 assert.throws(()=>inheritanceModel("AB","aa"));
});
test("diffusion conserves total and approaches equilibrium without overshooting",()=>{
 for(const initial of [0,25,50,90,100]){
  const result=diffusionModel(initial,.15,40);
  assert.ok(result.points.every(p=>Math.abs(p.left+p.right-100)<1e-9&&p.left>=0&&p.right>=0));
  for(let i=1;i<result.points.length;i++)assert.ok(Math.abs(result.points[i].left-50)<=Math.abs(result.points[i-1].left-50)+1e-10);
 }
 assert.equal(diffusionModel(90,.5,1).left,50);
 assert.equal(diffusionModel(90,0,40).left,90);
 assert.throws(()=>diffusionModel(90,.7,1));
 assert.throws(()=>diffusionModel(90,.2,1.5));
});
