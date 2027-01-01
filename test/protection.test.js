import { test } from "node:test";
import assert from "node:assert/strict";
import { Hami } from "../build/candidate/node_modules/@najdresearch/hami/index.js";

test("secrets, PII and configurable local checks", async t => {
  const secret = "Your verification code is 482193";
  const rules = await Hami.load({model:"secrets"});
  assert.equal(rules.protect("Email ada@example.org").text,"Email ada@example.org");
  assert.equal(rules.protect(secret).text,null);
  assert.equal((await Hami.load({model:"profanity"})).protect("fuck").text,"***");
  let calls = 0;
  const guard = await Hami.load({
    model:["pii","secrets","toxicity","policy"],
    classifiers:{ toxicity:() => { calls++; return 0.79; }, policy: t => t === "review" ? 1 : 0 },
    thresholds:{toxicity:0.8}
  });
  t.after(()=>guard.close());
  assert.equal(guard.protect(secret).blocked,true);
  assert.equal(calls,0);
  assert.equal(guard.protect("Email ada@example.org").text,"Email [EMAIL]");
  assert.equal(guard.protect("review").text,null);
  const score = await Hami.load({ model:"toxicity", classifiers:{toxicity:()=>0.8}, thresholds:{toxicity:0.8} });
  assert.equal(score.protect("مراجعة").blocked,true);
  assert.equal(score.detectMany(["one","two"]).length,2);
  score.close();
  assert.throws(()=>score.protect("closed"));
});

test("missing classifiers, invalid options and malformed scores fail closed", async () => {
  for(const cfg of [{model:"toxicity"},{model:[]},{model:["pii","sans"]},{model:["secrets","secrets"]},
    {model:"secrets",mode:"balanced"},{model:"secrets",thresholds:{typo:0.2}},
    {model:"toxicity",classifiers:{toxicity:()=>1},thresholds:{toxicity:2}}])
    await assert.rejects(Hami.load(cfg));
  for(const score of [NaN,Infinity,false,-1,1.1,null]){
    const detector=await Hami.load({model:"toxicity",classifiers:{toxicity:()=>score}});
    assert.throws(()=>detector.protect("sample"));
  }
});

test("privacy requests own their mappings and support extension selection", async () => {
  const hami = await Hami.load({ extensions: ["privacy"] });
  const first = hami.replace("Email ada@example.org");
  const second = hami.replace("Email alex@example.org");
  assert.ok(!first.text.includes("ada@example.org"));
  assert.equal(first.restore(first.text), "Email ada@example.org");
  first.close();
  assert.throws(() => first.restore("hello"));
  assert.equal(second.restore(second.text), "Email alex@example.org");
  second.close();
  hami.close();
  const guard = await Hami.load({extensions:["privacy","secrets","toxicity"], models:{toxicity:()=>0.9}});
  assert.equal(guard.protect("Hello").blocked, true);
  guard.close();
  for (const options of [{extensions:[]}, {extensions:["privacy","privacy"]}, {extensions:["toxicity"]}, {extensions:["privacy"], model:"pii"}, {models:{foo:()=>1}}])
    await assert.rejects(Hami.load(options));
});

test("custom privacy model validates offsets and supports restoration", async () => {
  const models = {privacy: () => [{type:"PERSON",start:0,end:3}]};
  const hami = await Hami.load({models});
  assert.equal(hami.mask("Ada writes"), "[PERSON] writes");
  const request = hami.replace("Ada writes");
  assert.equal(request.restore(request.text), "Ada writes");
  request.close();
  assert.throws(() => hami.mask("A"));
  hami.close();
  const guard = await Hami.load({extensions:["privacy","secrets"],models});
  assert.equal(guard.protect("Ada writes").text, "[PERSON] writes");
  guard.close();
});
