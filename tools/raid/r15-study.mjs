// Paired full matches. Each opening is repeated with the two entries
// exchanged. This harness never advances a special, cheaper simulation.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {dirname} from 'node:path'
import {buildEngine,loadEngine} from './train.mjs'
import {availableParallelism} from 'node:os'
import {pathToFileURL} from 'node:url'

export const maps15=['coast','canyon','fjord','city','caldera','pillars']
export const jets15=['falcon','wisp','volt','orca','raven']
export const guns15=['classic','heavy','stream','laser']
const cards={M:'standard',L:'horizon',S:'swift',N:'nova',D:'twin',R:'comet'}
export const kit15=(jet='falcon',gun='classic',pack='MMMMSSLB',first=pack[0])=>({jet,gun,pack,missile:cards[first]??cards[[...pack].find(k=>cards[k])]??'standard'})
// Equal racks replace two general-purpose stations on a common six-slot core.
// Additional equal-sized battery and clean tests separate primary guns.
export function grid15(kind){
  const jobs=[]
  const pair=(group,a,b,left,right)=>jobs.push({group,a,b,left,right})
  function all(group,list,fit){
    for(const [i,a] of list.entries())for(const b of list.slice(i+1))pair(group,a,b,fit(a),fit(b))
  }
  if(kind==='frames'||kind==='survey')all('jet',jets15,id=>kit15(id))
  if(kind==='guns'||kind==='survey')all('gun',guns15,id=>kit15('falcon',id))
  if(kind==='bare')all('bare',guns15,id=>kit15('falcon',id,'--------'))
  if(kind==='stores'||kind==='survey'){
    for(const id of ['S','L','N','D','R','P','F','B','-'])
      pair('store',id,'M',kit15('falcon','classic',id+id+'MMMMSL'),kit15('falcon','classic','MMMMMMSL'))
  }
  if(kind==='mix')all('jet-laser',jets15,id=>kit15(id,'laser','PPDDSSFF','D'))
  if(kind==='battery'){
    for(const id of ['S','L','N','D','R'])
      pair('battery',id,'M',kit15('raven','heavy',(id==='N'?'NNMM':id.repeat(4))+'PPFB'),kit15('raven','heavy','MMMMPPFB'))
  }
  return jobs
}
export function schedule15(groups,seed0,count,sizes,rules='R14',limit=14400){
  const list=[]
  for(let rep=0;rep<count;rep++)for(const n of sizes)for(const [idx,map] of maps15.entries()){
    const seed=seed0+rep*maps15.length+idx
    for(const j of groups)for(const flip of [0,1])list.push({...j,seed,map,n,flip,rules,limit})
  }
  return list
}
export function run15(e,j,store=false){
  const wing=x=>Array.from({length:j.n},()=>({...x}))
  const {rules,map,seed,limit}=j
  const s=e.createRaid({rules,map,seed,limit,boss:'spar',team:wing(j.flip?j.right:j.left),rivals:wing(j.flip?j.left:j.right)})
  const rec=store?new e.Recorder(s.config):undefined
  const teams=[0,1].map(()=>({damage:0,friendly:0,hp:0,fired:{},dealt:{},lost:0,crash:0,flare:0,boost:0,open:0,exposure:0,close:0}))
  const idx=s.sides.map(c=>+(c===j.flip))
  const first=[]
  while(!s.winner){
    e.stepRaid(s)
    rec?.append(s)
    for(const h of s.contacts){
      if(h.target<0||!h.part||!(h.power>0))continue
      const t=teams[idx[h.owner]],k=h.card??h.gun
      if(idx[h.owner]===idx[h.target]){t.friendly+=h.power;continue}
      t.dealt[k]=(t.dealt[k]??0)+h.power
      t.damage+=h.power
      if(!first.length)first.push(idx[h.owner],s.tick,k)
    }
    for(const event of s.events){
      if(event.type==='flare')teams[idx[event.actor]].flare++
      if(event.type==='crash')teams[idx[event.target]].crash++
    }
    for(const q of s.projectiles)if(q.born===s.tick){
      const t=teams[idx[q.owner]],id=q.card??q.gun
      t.fired[id]=(t.fired[id]??0)+1
    }
    if(!(s.tick%6))for(let i=0;i<s.p.length;i++){
      const a=s.p[i],b=s.p[s.target[i]]
      if(!a.life||!b?.life)continue
      const t=teams[idx[i]]
      t.boost+=+a.boosting||0
      const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,r=Math.hypot(dx,dy,dz)
      if(r<800){
        t.close++
        const axis=Math.cos(a.pitch)
        if((dy*Math.sin(a.pitch)-axis*(dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw)))>r*.995)t.open++
      }
      t.exposure++
    }
  }
  s.p.forEach((a,i)=>{const t=teams[idx[i]];t.hp+=Math.max(0,a.life);t.lost+=+(a.life<=0)})
  const winner=s.winner==='draw'?.5:Number((s.winner==='team')!==!!j.flip)
  const result={...j,tick:s.tick,winner,first,teams}
  if(store)result.tape=rec.finish(s)
  return result
}
export async function experiment15(jobs,file,workers=8,bundle){
  const start=Date.now(),source=bundle??await buildEngine()
  if(!jobs.length)throw Error('empty schedule')
  await mkdir(dirname(file),{recursive:true})
  const results=[]
  let next=0
  await Promise.all(Array.from({length:Math.max(1,Math.min(availableParallelism(),workers,jobs.length))},()=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{source},execArgv:[]})
    const send=()=>{if(next<jobs.length)worker.postMessage([next,jobs[next++]])
      else worker.postMessage(null)}
    worker.on('message',packet=>{
      if(packet.error){worker.terminate();reject(Error(packet.error));return}
      const [i,row]=packet
      results.push([i,row])
      if(results.length%60===0)console.log(results.length,'/',jobs.length,Math.round((Date.now()-start)/1000)+'s')
      send()
    })
    worker.on('error',reject)
    worker.on('exit',c=>c?reject(Error('worker '+c)):resolve())
    send()
  })))
  const data=results.sort((a,b)=>a[0]-b[0]).map(x=>x[1])
  if(data.length!==jobs.length)throw Error('incomplete')
  await writeFile(file,JSON.stringify(data))
  console.log(file,data.length,Math.round((Date.now()-start)/1000)+'s')
  return data
}
if(!isMainThread&&workerData?.source){
  const e=await loadEngine(workerData.source)
  parentPort.on('message',packet=>{
    if(!packet){parentPort.close();return}
    try{parentPort.postMessage([packet[0],run15(e,packet[1])])}
    catch(error){parentPort.postMessage({error:String(error)+' '+JSON.stringify(packet[1])})}
  })
}else if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [label='survey',seed='150000',count='1',sizes='1',rules='R14',workers='8',file='.cache/lead15/'+label+'.json']=process.argv.slice(2)
  const pairs=label.endsWith('.json')?JSON.parse(await readFile(label,'utf8')):label.split(',').flatMap(grid15)
  await experiment15(schedule15(pairs,+seed,+count,sizes.split(',').map(Number),rules),file,+workers)
}
