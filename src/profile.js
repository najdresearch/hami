import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";

export async function withProfile(cls, profile, detect) {
  const spec = JSON.parse(await readFile(resolve(profile,"types.json"),"utf8"));
  if (!Array.isArray(spec.custom) || !spec.custom.every(k=>typeof k==="string" && k.length===64))
    throw Error("Recompile this profile with the current Hami Compiler");
  const keys=new Set(spec.custom);
  const font=await cls.load({model:"sans",profile});
  return text=>{
    const hits=detect(text);
    const added=font.detect(text).filter(h=>keys.has(
      createHash("sha256").update(h.type+"\0"+h.text).digest("hex")
    ));
    if(!added.length) return hits;
    const result=[];
    for(const hit of [...hits,...added].sort((a,b)=>a.start-b.start||b.end-a.end)){
      const last=result.at(-1);
      if(!last||hit.start>=last.end) result.push(hit);
      else if(hit.end>last.end) result[result.length-1]={
        start:last.start,end:hit.end,type:"PII",text:text.slice(last.start,hit.end)
      };
    }
    return result;
  };
}
