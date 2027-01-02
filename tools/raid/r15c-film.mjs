import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {formation} from './c15/lineup.mjs'
import {plot} from './r15b-film.mjs'
import {observe} from '../tactics/observe.mjs'
import {settings,play,practiceRound} from './train.mjs'

// Curated from independent runs. Regenerate with the same game engine.
// Include only command tapes, never source from a competition entry.
const picks=[
 ['峰林交叉','H','M','pillars',5173001,'cross'],
 ['绕山突袭','H','M','caldera',5166002,'flank'],
 ['追兵入网','I','N','canyon',5157000,'assist'],
 ['回马一击','P','H','city',5153009,'again'],
 ['海上接应','P','H','coast',5162003,'assist'],
 ['峡湾折返','O','J','fjord',5158001,'again']
]
export async function gallery(engine,reels){
 const dir='dist/raid-examples-r15c'
 await mkdir(dir,{recursive:true})
 const charts=[]
 for(const [label,blue,red,map,seed,metric] of picks){
   const teams=[formation(blue),formation(red)]
   const flags=['--rules','R15C','--team','2','--red','2','--map',map,'--seed',String(seed)]
   const pilots=[]
   for(const [side,t] of teams.entries()){
     const p=t.default
     flags.push(side?'--redEntry':'--entry',p.entry)
     for(const [k,file] of p.pilots.entries()){
       flags.push((side?'--redKit':'--kit')+(k+1),p.kits[k])
       pilots.push({id:(side?[0,3]:[1,2])[k],source:t.sources[file]})
     }
   }
   const {config}=await settings(flags)
   const roster=t=>[1,2].map(k=>({name:t.name+' '+k,role:k===1?'长机':'僚机'}))
   config.roster=roster(teams[0]);config.redRoster=roster(teams[1])
   const {row,tape}=await practiceRound(config,()=>play(engine,config,pilots,true))
   const movie=new engine.Projection(tape),obs=observe(true)
   obs.frame(movie.state)
   while(!movie.state.winner){if(movie.state.tick>=tape.ticks)throw Error('未结算');movie.index(1);obs.frame(movie.state)}
   if(!obs.m.a.some(t=>t[metric])||row.winner!==movie.state.winner||obs.m.crashes)throw Error(label+' 精选事件不符')
   const chart=plot({tape,frames:obs.frames,events:obs.events,result:{win:row.winner}},label)
   charts.push(chart);reels.push(tape)
   console.log(label,map,seed,row.seconds,tape.signature)
   await writeFile(dir+'/'+String(charts.length).padStart(2,'0')+'-'+label+'-'+seed+'.raid.json',JSON.stringify(tape))
 }
 const template=await readFile('tools/raid/r15b-film.html','utf8')
 await writeFile('dist/战术分化复盘.html',template.replaceAll('R15B','R15C').replaceAll('双机战术复盘','战术分化复盘')
   .replace('/*FILMS*/[]',()=>JSON.stringify(charts).replaceAll('<','\\u003c')))
}
