// Export only the verified public npm runtime and its inference adapter.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const out=process.argv[2];
const pkg=new URL('.',import.meta.resolve('@najdresearch/hami'));
const bytes=readFileSync(new URL('hami.wasm',pkg));
const sha=createHash('sha256').update(bytes).digest('hex');
assert.equal(sha,'9de32a3f7235ca108ce4d5c857803af25dce12a6323e1887c29415e2b2cfa5b0');
const types=readFileSync(new URL('spoof.js',pkg),'utf8').match(/export const types = new Set\(\[[\s\S]*?\]\);/)[0];
const adapter=readFileSync(new URL('embedded.js',pkg),'utf8').replace('import {types} from "./spoof.js";',types);
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'hami.wasm'),bytes);
writeFileSync(join(out,'detect.mjs'),adapter+`
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const bytes=readFileSync(new URL('./hami.wasm',import.meta.url));
if(createHash('sha256').update(bytes).digest('hex')!=='${sha}') throw Error('Detector checksum mismatch');
export const detect=await loadWasm(bytes);
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
 const text=process.argv.slice(2).join(' ') || 'Email ada@example.org';
 console.log(JSON.stringify(detect(text), null, 2));
}
`);
for(const name of ['LICENSE','NOTICE','NOTICE.md','MODEL_CARD.md']) copyFileSync(name,join(out,name==='MODEL_CARD.md'?'README.md':name));
writeFileSync(join(out,'SHA256SUMS'),['hami.wasm','detect.mjs'].map(name=>createHash('sha256').update(readFileSync(join(out,name))).digest('hex')+'  '+name+'\n').join(''));
