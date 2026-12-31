// Full game, public pilots. Summarise paired tactics without editing play().
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {buildEngine,settings} from './train.mjs'
const w=resolve('.cache/lead11'),folder=resolve(w,process.argv[2]??'survey')
mkdirSync(folder,{recursive:true})
const temp=resolve(w,'metrics-'+process.pid+'.mjs')
const instrument=readFileSync(new URL('./train.mjs',import.meta.url),'utf8')
 .replaceAll("from './","from '../../tools/raid/").replaceAll("import('./","import('../../tools/raid/")
 .replace('let first=null','let first=null;const detail=[]')
 .replace('eventCounts[event.type]=',`if(['phase','launch','maneuver','warning','kill','module','crash','burst'].includes(event.type)||event.type==='hit'&&event.weapon==='salvo')detail.push([s.tick,event.type,event.actor,event.target,event.weapon??'',event.detail??'',s.p[0].life,Math.round(s.p[0].speed),event.value??0,s.p[event.target]?.life??0])
        eventCounts[event.type]=`)
 .replace('const row={seed:config.seed','const row={detail,seed:config.seed')
writeFileSync(temp,instrument)
const {batch}=await import(pathToFileURL(temp))
const engine=await buildEngine(),n=Number(process.argv[3]??24),seed=Number(process.argv[4]??483901)
const pair='examples/raid/pair.js',coop='examples/raid/coop-pair.js',l='raven:laser:RRRRSSFF:comet',h='falcon:heavy:RRMMSSFF:comet',v='volt:classic:MMMMSSLB'
const user=process.argv.slice(5)
const corrected=resolve(folder,'inertial-pair.js')
if(user.includes('adjusted')){
  // Paired sensitivity test. Keep the pilot's decisions, equipment,
  // radio, tracking lag and target choices. Change only muzzle speed
  // and subtract carrier motion along each axis of projectile flight.
  let source=readFileSync(coop,'utf8').replaceAll('speed: 1290','speed: 1140').replaceAll('speed: 1560','speed: 1410')
  for(const axis of 'xyz'){
    const key=' + a'+axis+' * h'
    if(source.split(key).length!==2)throw Error('请核对原协同程序的提前量')
    source=source.replace(key,key+' - a.v'+axis+' * dt')
  }
  writeFileSync(corrected,source)
}
for(const [name,bot,k1,k2,boss='elite'] of [
 ['pair',pair,l,l],['pursuit','examples/raid/pursuit.js',l,l],['heavy',coop,h,v],...(user.includes('adjusted')?[['adjusted',corrected,h,v]]:[]),['laser',coop,l,l],['stock',null],['ace',pair,l,l,'ace'],['mixed',coop,'raven:laser:LLSSFFBB:horizon',h],['normal',null,null,null,'ace'],['team','examples/raid/flight.js',h,v],['teamLaser','examples/raid/flight.js',l,l]]){
 if(user.length&&!user.includes(name)||bot&&!existsSync(bot))continue
 const args=['--rules',process.env.RULES??'R11','--boss',boss,'--games',String(n),'--workers',process.env.WORKERS??'4','--seed',String(seed),'--save','sample.json']
 if(bot)args.push('--pilot1',bot,'--pilot2',bot,'--kit1',k1,'--kit2',k2)
 const {report,tape}=await batch(await settings(args),undefined,engine)
 writeFileSync(resolve(folder,name+'.json'),JSON.stringify(report))
 writeFileSync(resolve(folder,name+'.raid.json'),JSON.stringify(tape))
 const {summary:x,rows:r}=report,has=(k,j=5,t)=>r.filter(g=>g.detail.some(e=>e[j]===k&&(!t||e[1]===t))).length
 const crash=r.filter(g=>g.detail.some(e=>e[1]==='crash'&&e[2]===0)).length
 console.log(name,x.wins+'/'+n,x.medianSeconds,'3',has('迎头截击',5,'phase'),'lance',has('lance',4,'launch'),'salvo',has('salvo',4,'launch'),'kills',has('salvo',4,'kill'),'cobra',has('眼镜蛇反咬'),'slice',has('矢量斜切'),'crash',crash,'time',x.atLimit)
}
