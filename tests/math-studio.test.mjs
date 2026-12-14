import test from "node:test";
import assert from "node:assert/strict";
import {compileExpression,sampleGraph,solveEquation,rightTriangle} from "../lib/workspace/math-studio.ts";
test("parser applies precedence, unary signs and right-associative powers",()=>{
 for(const [raw,x,expected] of [["2+3*4",0,14],["(2+3)*4",0,20],["-2^2",0,-4],["2^3^2",0,512],["2^-2",0,.25],["x^2-4",3,5],["1e-3*1000",0,1],["sqrt(81)+2^3",0,17],["2×3−1",0,5]])assert.equal(compileExpression(raw)(x),expected,raw);
 assert.ok(Math.abs(compileExpression("sin(pi/2)")(0)-1)<1e-12);
});
test("parser rejects unsupported syntax and bounded input violations",()=>{
 for(const raw of ["","2x","globalThis","constructor(1)","sin()","alert(1)","x;1","x.foo","2+","1e999","2**3","(".repeat(40)+"1"+")".repeat(40),"1+".repeat(128)+"1"])assert.throws(()=>compileExpression(raw),undefined,raw);
 assert.equal(compileExpression("1/x")(0),Infinity);
 assert.ok(Number.isNaN(compileExpression("sqrt(x)")(-1)));
});
test("graph sampling bounds points and avoids bridging visible reciprocal poles",()=>{
 const segments=sampleGraph(compileExpression("1/x"),-5,5,-5,5);
 assert.ok(segments.length>=2);
 for(const segment of segments){assert.ok(segment.length>1);assert.ok(segment.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=5&&Math.abs(p.y)<=5));assert.ok(segment.every(p=>p.x<0)||segment.every(p=>p.x>0));}
 assert.throws(()=>sampleGraph(compileExpression("x"),5,-5,-5,5));
 assert.ok(sampleGraph(compileExpression("sqrt(x)"),-5,5,-5,5).flat().every(p=>p.x>=0));
});
test("equations distinguish linear, degenerate, repeated and complex roots",()=>{
 assert.deepEqual(solveEquation(0,2,-4),{kind:"linear",roots:[2]});
 assert.equal(solveEquation(0,0,0).kind,"all");
 assert.equal(solveEquation(0,0,1).kind,"none");
 assert.deepEqual(solveEquation(1,0,-4).roots,[-2,2]);
 assert.deepEqual(solveEquation(1,-2,1).roots,[1]);
 const complex=solveEquation(1,0,4);assert.equal(complex.kind,"complex");assert.equal(complex.imaginary,2);
 const stable=solveEquation(1,1e9,1);assert.ok(Math.abs(stable.roots[1]+1e-9)<1e-18);
 assert.throws(()=>solveEquation(Infinity,1,1));
});
test("geometry validates lengths and computes right triangle properties",()=>{
 assert.deepEqual(rightTriangle(3,4),{hypotenuse:5,area:6,perimeter:12});
 for(const value of [0,-1,Infinity,NaN,1e7])assert.throws(()=>rightTriangle(value,4));
});
