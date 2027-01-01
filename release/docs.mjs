import {cpSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
const root=resolve(process.argv[2] || 'builder')
const {buildProject}=await import(pathToFileURL(resolve(root,'project.mjs')))
const versions=JSON.parse(readFileSync(resolve(root,'projects.json')))
const artifacts=resolve('build/guide-inputs')
for(const [name, version] of Object.entries(versions)){
  const source=resolve(name==='hami'?'.':'sources/'+name)
  buildProject(resolve(source,'docs'))
  const key=name+'-'+version
  cpSync(resolve(source,'build/docs',key),resolve(artifacts,key),{recursive:true})
}
execFileSync(process.execPath,['assemble.mjs'],{cwd:root,env:{...process.env,NAJD_ARTIFACTS:artifacts},stdio:'inherit'})
const worker='build/worker/.cloudflare/output/v1'
cpSync('release/worker.config.json',worker+'/workers/default/worker.config.json')
cpSync('release/config.json',worker+'/config.json')
cpSync(resolve(root,'.rehearsal'),worker+'/workers/default/assets',{recursive:true})
