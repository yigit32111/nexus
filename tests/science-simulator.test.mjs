import test from "node:test";
import assert from "node:assert/strict";
import {waveModel,inheritanceModel,diffusionModel,circuitModel,refractionModel} from "../lib/workspace/science-simulator.ts";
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

test("ideal series circuit obeys Ohm's law and voltage conservation",()=>{
 const result=circuitModel(6,200,400);
 assert.equal(result.resistance,600);assert.equal(result.current,.01);
 assert.equal(result.drop1,2);assert.equal(result.drop2,4);
 assert.equal(circuitModel(0,100,100).current,0);
 for(const args of [[10,200,400],[6,0,400],[6,200,Infinity]])assert.throws(()=>circuitModel(...args));
});
test("refraction follows Snell's law and detects total internal reflection",()=>{
 const result=refractionModel(1,1.5,40);
 assert.ok(Math.abs(1.5*Math.sin(result.transmitted*Math.PI/180)-Math.sin(40*Math.PI/180))<1e-12);
 assert.equal(refractionModel(1,1.5,0).transmitted,0);
 assert.ok(Math.abs(refractionModel(1.5,1.5,60).transmitted-60)<1e-10);
 const tir=refractionModel(1.5,1,60);assert.equal(tir.transmitted,null);assert.equal(tir.totalInternalReflection,true);
 const critical=refractionModel(1.5,1,0).critical;
 assert.ok(Math.abs(refractionModel(1.5,1,critical).transmitted-90)<1e-5);
 assert.throws(()=>refractionModel(0,1.5,40));
 assert.throws(()=>refractionModel(1,1.5,90));
});
