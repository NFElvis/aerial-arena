import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {ground} from '../../src/terrain.ts'
import {roof} from '../../src/regions.ts'
import {arenas} from '../../src/catalog.ts'
import {fleet} from '../../src/fleet.ts'
import {deployments as formations} from '../../src/raid/rules.ts'
import {example15b} from './r15b-lab.mjs'

// Deliberately chosen game film, separate from the aggregate experiment.
const picks=[
 ['雪岭接应','ridge','brace',159708,'fjord',0],
 ['峰林俯冲','ridge','frontal',159711,'pillars',1],
 ['港湾夹击','stock','wing',159709,'city',1],
 ['火山交会','stock','wing',159704,'caldera',0],
 ['云岬重赛','hook','stock',865301,'coast',0,240]
]
export function plot(film,label){
 const {tape:{config:c},frames,events,result}=film
 const seats=[c.rivals[0],...c.team,c.rivals[1]]
 const names=[c.redRoster[0],...c.roster,c.redRoster[1]].map(a=>a.name)
 const points=frames.flatMap(f=>f[1].filter(p=>p[3]>0))
 function range(i){
   const pts=points.map(p=>p[i]),low=Math.min(...pts),high=Math.max(...pts)
   return [(low+high)/2,high-low]
 }
 const [x,w]=range(0),[z,h]=range(2),span=Math.max(w,h,4200)+970
 const heights=[],n=192
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const u=x+((i+.5)/n-.5)*span,v=z+((j+.5)/n-.5)*span
   heights.push(Math.round(Math.max(ground(u,v,c.map),c.map==='city'?roof(u,v,12):0)/10))
 }
 return {label,n,x,z,span,heights,frames,events,names,seed:c.seed,arena:arenas[c.map].name,
   team:formations[c.entry??'cruise'],red:formations[c.redEntry??'cruise'],end:frames.at(-1)[0],winner:result.win,
   seats:seats.map((a,i)=>[fleet[a.jet].name,a.pack,['红 1','蓝 1','蓝 2','红 2'][i]])}
}
export async function tacticalFilms(e,reels){
 const folder='dist/raid-examples-r15b'
 await mkdir(folder,{recursive:true})
 const plots=[]
 for(const [i,[label,...match]] of picks.entries()){
   const film=await example15b(e,...match)
   const t=film.tape
   console.log(label,t.config.seed,t.signature,t.ticks)
   await writeFile(folder+'/'+String(i+6).padStart(2,'0')+'-'+label+'-'+t.config.seed+'.raid.json',JSON.stringify(t))
   plots.push(plot(film,label))
   reels.push(t)
 }
 const template=await readFile('tools/raid/r15b-film.html','utf8')
 await writeFile('dist/双机战术复盘.html',template.replace('/*FILMS*/[]',()=>JSON.stringify(plots)))
}
