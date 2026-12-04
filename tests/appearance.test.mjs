import test from "node:test";
import assert from "node:assert/strict";
import {normalizeAppearance,APPEARANCE_ACCENTS} from "../lib/core/appearance.ts";
const defaults={accent:"default",density:"comfortable",motion:"system"};
test("older account preferences preserve the original appearance",()=>{
 for(const value of [null,undefined,[],42,"compact",{}])assert.deepEqual(normalizeAppearance(value),defaults);
});
test("only supported appearance choices are accepted",()=>{
 for(const {id} of APPEARANCE_ACCENTS)assert.equal(normalizeAppearance({accent:id}).accent,id);
 assert.deepEqual(normalizeAppearance({accent:"lavender",density:"compact",motion:"reduced",extra:"ignored"}),{accent:"lavender",density:"compact",motion:"reduced"});
 assert.deepEqual(normalizeAppearance({accent:"url(example)",density:"tiny",motion:true}),defaults);
});
