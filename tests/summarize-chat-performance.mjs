// Pool --raw files from a single revision and load profile. Percentiles of
// individual rounds are kept for comparison, never averaged or trimmed.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {percentiles} from "./performance-samples.mjs";

const paths=process.argv.slice(2);
assert.ok(paths.length,"Provide raw samples from at least one round");
const pooled={},rounds=[];
let profile;
for(const path of paths){
  const {node,chromium,concurrency,warmup,batches,environmentReads,mix,account,chat,...ui}=
    JSON.parse(readFileSync(path,"utf8"));
  const current=chromium?{chromium}:{node,concurrency,warmup,batches};
  profile??=current;
  assert.deepEqual(current,profile,"Mixed engines or load profiles");
  const data=chromium?ui:{...account,...chat};
  const round={environmentReads,mix};
  for(const [name,values] of Object.entries(data)){
    assert.ok(Array.isArray(values),"Expected --raw samples");
    assert.equal(values.length,chromium?60:concurrency*batches);
    (pooled[name]??=[]).push(...values);
    round[name]=percentiles(values);
  }
  rounds.push(round);
}
const summary=Object.fromEntries(Object.entries(pooled).map(([key,values])=>[key,percentiles(values)]));
console.log(JSON.stringify({profile,summary,rounds},null,2));
