import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
const {examples}=JSON.parse(readFileSync("docs/examples.json"));
for (const {lang,steps} of examples) for(const [action,step] of Object.entries(steps)){
 test(lang+" "+action+" quickstart",()=>{
  const actual=execFileSync(process.execPath,["--input-type=module","-e",step.javascript],{encoding:"utf8"});
  assert.equal(actual.trim(),step.output.trim());
 });
}
