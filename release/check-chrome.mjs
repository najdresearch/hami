import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const dir=resolve(process.argv[2])
const manifest=JSON.parse(await readFile(resolve(dir,'manifest.json')))
assert.equal(manifest.version,(await readFile('VERSION','utf8')).trim())
for(const file of [manifest.background.service_worker,manifest.side_panel.default_path,...Object.values(manifest.icons),...manifest.content_scripts.flatMap(c=>[...c.js,...(c.css||[])])]){
  await readFile(resolve(dir,file))
}
globalThis.chrome={runtime:{getURL:name=>name}}
globalThis.fetch=async name=>{
  assert.equal(name,'hami.wasm')
  return new Response(await readFile(resolve(dir,name)),{headers:{'Content-Type':'application/wasm'}})
}
const {withDetector}=await import(pathToFileURL(resolve(dir,'engine.js')))
await withDetector(engine=>{
  for(const prompt of ['Email hr@company.com now','راسل hr@company.com الآن']){
    const hits=engine.detect(prompt)
    assert(hits.some(hit=>prompt.slice(hit.start,hit.end)==='hr@company.com'))
  }
  assert.deepEqual(engine.detect('Good morning.'),[])
})
console.log('Chrome archive assets and bilingual detector passed')
