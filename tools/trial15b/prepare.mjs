import {copyFileSync,existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join,resolve,relative} from 'node:path'
import {randomInt} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {script} from '../raid/r15b-lab.mjs'
import {need,readJSON,rootOnly} from '../duet/files.mjs'
import {verifyScripts} from './script.mjs'
import {verifyCapacity} from '../director/process.mjs'
import {book,waves,here,devices,writeGate,inspect} from './routes.mjs'
import {seats,folder,save,encode,digest,collect} from './seat.mjs'
import {digestFile} from './archive.mjs'
import {renderDesk as renderTimeline} from './editor.mjs'
import {schedule} from './judge.mjs'

export const engineId='d421d039a24ec2bda4ac00deb2a4ccb4939189106b71a9ce9cc373f69a785c4d'
const kitId='30f6e7f2e4e5e793a24df0c2e32e3514cbcd83315159a7d5390cdc9e57b55de0'
const kit=resolve(here,'../../dist/raid-practice-r15b/tools/raid')
const docs=['PROMPT.md','RULES.md','FLIGHT.md']
const copies=[...docs,'main.js','team.json']
const clean=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n').trimEnd()+'\n'
const unit=(entry,kits,pilots,sources)=>({default:{entry,kits,pilots},maps:{},sources})
export async function reference(){
 const dual=async(id,kit)=>unit('cruise',[kit,kit],['one.js','one.js'],{'one.js':await script(id)})
 return {E:await dual('straight','wisp:classic:MMMMSSLB'),F:await dual('frontal','wisp:stream:PPDDSSFF:twin'),
   G:unit('trail',['wisp:classic:MMMMSSLB','wisp:classic:MMMMSSLB'],['one.js','two.js'],{'one.js':await script('ridgeM'),'two.js':await script('attack')})}
}
const deskFiles=['lineup.json','benchmarks.json','referee/train.mjs','referee/engine.mjs','host/openings.json','host/paths.json']
function hostCode(){
 return Object.fromEntries(['seat.mjs','script.mjs','script-runtime.mjs','script-setup.mjs','lab.mjs','farm.mjs','pipe.mjs','archive.mjs','routes.mjs','broker.mjs','judge.mjs','control.mjs','prepare.mjs',
 '../director/process.mjs','../director/SeatJob.cs','../director/events.mjs','../director/adapters.mjs','../duet/files.mjs'].map(file=>[file,digest(clean(join(here,file)))]))
}
export function verify(root){
 const lock=readJSON(join(root,'host/lock.json'))
 need(lock.base==='c9e3542'&&lock.engine===engineId,'版本错误')
 for(const [file,hash] of Object.entries(lock.files))need(digestFile(join(root,file))===hash,'固定材料已变更 '+file)
 need(JSON.stringify(lock.host)===JSON.stringify(hostCode()),'调度程序有更新，请核对准备版本')
 need(digestFile(join(root,'referee/train.mjs'))===kitId&&digestFile(join(root,'referee/engine.mjs'))===engineId,'训练内核不符')
 for(const id of seats){
   if(existsSync(join(folder(root,id),'control/clock.json')))continue
   const work=join(folder(root,id),'Work')
   need(readdirSync(work).length===copies.length&&copies.every(f=>digestFile(join(work,f))===digestFile(join(root,'neutral',f))),'起始包存在差异 '+id)
 }
 return lock
}
export async function prepare(root,{demo=false,paths=devices(),previous=null}={}){
 root=resolve(root)
 need(!existsSync(root),'目录已存在，不覆盖既有比赛或席位')
 need(digestFile(join(kit,'train.mjs'))===kitId&&digestFile(join(kit,'engine.mjs'))===engineId,'请先用 R15B 原版练习包构建')
 mkdirSync(root)
 root=rootOnly(root)
 for(const dir of ['neutral','referee','host'])mkdirSync(join(root,dir))
 if(demo)writeFileSync(join(root,'DEMO'),'离线假人。全部为演示，不参与比赛。')
 for(const name of ['train.mjs','engine.mjs'])copyFileSync(join(kit,name),join(root,'referee',name))
 copyFileSync(join(kit,'../../第三方许可.txt'),join(root,'referee','第三方许可.txt'))
 for(const file of copies)writeFileSync(join(root,'neutral',file),clean(join(here,['RULES.md','PROMPT.md'].includes(file)?'':'public',file)))
 const seeds=demo?[431,432,433,434,435,436]:previous?readJSON(join(previous,'host/openings.json')):Array.from({length:6},()=>randomInt(1,2147483646))
 need(schedule(seeds).length===252,'排程异常')
 save(join(root,'host/openings.json'),seeds)
 save(join(root,'host/paths.json'),paths)
 save(join(root,'lineup.json'),{players:book,waves,seconds:3600,rules:'AA-R15B',maps:6,matchSeconds:150,games:252,openingCommitment:digest(encode(seeds))})
 const initial=collect(join(root,'neutral'))
 save(join(root,'benchmarks.json'),demo?{E:initial,F:initial,G:initial}:await reference())
 const files=[...deskFiles,...copies.map(f=>'neutral/'+f)]
 for(const id of seats){
   const base=folder(root,id)
   for(const name of ['Work','control'])mkdirSync(join(base,name),{recursive:true})
   for(const name of copies){
     copyFileSync(join(root,'neutral',name),join(base,'Work',name))
     if(docs.includes(name))files.push(relative(root,join(base,'Work',name)))
   }
   writeGate(root,id)
   files.push(relative(root,join(base,'Gate',id==='D'?'seat.yml':'opencode.json')))
 }
 const fixed=Object.fromEntries(files.map(f=>[f,digestFile(join(root,f))]))
 const lock={base:'c9e3542',engine:engineId,mode:demo?'demo':'staged',files:fixed,host:hostCode()}
 save(join(root,'host/lock.json'),lock)
 verify(root)
 await renderTimeline(root)
 return root
}
export async function doctor(root){
 const lock=verify(root)
 verifyScripts()
 const routes=inspect(root,readJSON(join(root,'host/paths.json')))
 await verifyCapacity(0)
 const record={mode:lock.mode,at:new Date().toISOString(),engine:lock.engine,routes,operation:'metadata-only'}
 save(join(root,'host/local-check.json'),record)
 return record
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,cmd,dir]=process.argv
 need(dir&&['prepare','doctor','verify'].includes(cmd),'用法 prepare.mjs prepare|doctor|verify 赛区')
 const root=resolve(dir)
 if(cmd==='prepare')await prepare(root,{previous:process.argv[4]})
 if(cmd==='doctor')console.log(await doctor(root))
 else console.log(verify(root).mode,root)
}
