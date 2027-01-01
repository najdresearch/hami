import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
const {examples}=JSON.parse(readFileSync("docs/examples.json"));
for (const {lang,steps,values} of examples) for(const [action,step] of Object.entries(steps)){
 test(lang+" "+action+" quickstart",()=>{
  const actual=execFileSync(process.execPath,["--input-type=module","-e",step.javascript],{encoding:"utf8",cwd:"build/candidate"});
  if (action === "replace") {
    for (const [, original] of values) assert.ok(!actual.includes(original));
    assert.match(actual.trim(), lang === "en" ? /^Email .+ at .+@.+\.$/ : /^راسل .+ على .+@.+\.$/);
  } else assert.equal(actual.trim(),step.output.trim());
 });
}
