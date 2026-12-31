import {calls} from '../../src/raid/channel.ts'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const root=new URL('../../.cache/r2-voices/',import.meta.url)
export async function radioAssets(render=false){
  const actors={'折锋':['Kangkang',1.16,.84],'塔台':['Huihui',1.24,.98],'僚机':['Yaoyao',1.20,.97],'机务':['Yaoyao',1.21,.86]}
  const legacy=Object.entries(calls).filter(([key])=>!key.startsWith('ash')&&!key.startsWith('vet'))
  const contents=JSON.stringify(legacy.map(([key,[who,text]])=>{
    const [voice,rate,pitch]=actors[who]
    return {key,voice:'Microsoft '+voice,text,rate,pitch}
  }))
  const manifest=new URL('voice.json',root)
  if(render){
    await mkdir(root,{recursive:true})
    await writeFile(manifest,contents)
    execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','RemoteSigned','-File',fileURLToPath(new URL('./radio.ps1',import.meta.url))],{windowsHide:true,stdio:'inherit'})
  }
  if(await readFile(manifest,'utf8').catch(()=>'')!==contents)return {}
  const files={}
  for(const [key] of legacy){
    const raw=await readFile(new URL(key+'.wav',root)).catch(()=>null)
    if(raw?.toString('ascii',0,4)==='RIFF')files[key]=raw.toString('base64')
  }
  return files
}
