// Direct reactor calls. No filesystem, network or worker-process capabilities.
import {types} from "./spoof.js";

export function detector(run) {
  return (text) => {
    if (typeof text !== "string" || text.length > 1048576 || /[\ud800-\udfff]/u.test(text))
      throw TypeError("Invalid Unicode message");
    const spans = JSON.parse(run(text));
    const offsets = [0];
    for (const c of text) offsets.push(offsets.at(-1) + c.length);
    let last = 0;
    return spans.map(([a,b,type]) => {
      if (!Number.isInteger(a) || !Number.isInteger(b) || a<last || b<=a ||
          b>=offsets.length || !types.has(type)) throw Error("Invalid detector output");
      last=b;
      const start=offsets[a], end=offsets[b];
      return {start,end,type,text:text.slice(start,end)};
    });
  };
}
export async function loadWasm(bytes) {
  return detector(await loadRawWasm(bytes));
}

// The combined model uses Unicode code points throughout, with a single
// conversion to JavaScript string offsets at the outer API boundary.
export async function loadRawWasm(bytes) {
  const deny = () => 8;
  const {instance} = await WebAssembly.instantiate(bytes, {
    wasi_snapshot_preview1: {fd_close:deny,fd_seek:deny,fd_write:deny,random_get:deny}
  });
  const api=instance.exports;
  api._initialize();
  const encoder=new TextEncoder(),decoder=new TextDecoder("utf-8",{fatal:true});
  let invalid=false;
  const run=text=>{
    if(invalid) throw Error("Reload Hami after a WebAssembly trap");
    const input=encoder.encode(text);
    if(input.length>1048576) throw RangeError("Message exceeds 1 MiB");
    let p;
    try {
      p=api.hami_input(input.length);
      new Uint8Array(api.memory.buffer,p,input.length).set(input);
      const n=api.hami_detect(p,input.length,0,0);
      if(n<2) throw Error("Detection failed");
      return decoder.decode(new Uint8Array(api.memory.buffer,api.hami_output(),n));
    } catch(e) {invalid=true;throw e;}
    finally {
      if (p !== undefined) new Uint8Array(api.memory.buffer,p,input.length).fill(0);
      input.fill(0);
    }
  };
  const detect = detector(run);
  if(detect("Badge: X-345")[0]?.type!=="EMPLOYEE_ID") throw Error("Invalid detector");
  return run;
}
