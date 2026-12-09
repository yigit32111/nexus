import test from "node:test";
import assert from "node:assert/strict";
import {imageCreationPrompt} from "../lib/chat/tool-intent.ts";
test("physical objects do not activate direct paid image dispatch",()=>{
 for(const q of ["Bana elinde çay tutan insan maketi yap","Bana robot heykeli yap","Bana oyuncak araba yap","Bana 3D model araba yap","Bana kostüm çiz"])assert.equal(imageCreationPrompt(q),null,q);
});
