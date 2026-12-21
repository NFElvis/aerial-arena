import {createHmac,randomBytes} from 'node:crypto'
import {sha} from './draw.mjs'
import {arenaIds} from '../../src/catalog.ts'

export const phases=['first','final','compare']
export const coaches=Object.freeze({cross:'gull',circle:'wick',extend:'post',pressure:'bell'})
export const targets=['track','weave']
export const limits=Object.freeze({first:{minutes:90,practice:900},final:{minutes:45,practice:450}})
export function names(count){
  if(!Number.isInteger(count)||count<2||count>16)throw Error('席位数应为 2 至 16')
  return Array.from({length:count},(_,i)=>String.fromCharCode(65+i))
}
export const nonce=()=>randomBytes(32).toString('hex')
export function policy(count=4,mode='official'){
  if(!['official','demo','quick'].includes(mode))throw Error('未知赛制')
  const quick=mode==='quick'
  return {mode,drawPolicy:'shared-courses-v1',seats:names(count),maps:quick?['coast','pillars']:[...arenaIds],lanes:quick?[1]:[1,2,3,4],
    draws:{first:1,final:quick?1:4,compare:1},limits,practiceBatch:24,scoring:'3-2-1-0/r5'}
}
export function plan(config,phase,key,seats=config.seats){
  if(!phases.includes(phase)||!/^[0-9a-f]{64}$/.test(key))throw Error('赛程阶段或密钥无效')
  const list=[],seen=new Set(),courses=[]
  const hash=data=>createHmac('sha256',key).update(data).digest('hex')
  // All pairings face the same hidden courses, down to the spawn offsets
  // and private RNG streams. Different stages have independent secret keys.
  // This makes equal programs tie even against a third, unrelated opponent.
  if(config.drawPolicy!=='shared-courses-v1')throw Error('请用复盘包内的同版工具核对旧排练')
  for(const map of config.maps)for(const lane of config.lanes)for(let i=0;i<config.draws[phase];i++){
    const prefix=['S1',phase,map,lane].join('/')
    const code=hash(prefix+'/'+i)
    const orientation=(parseInt(hash(prefix+'/end').slice(0,2),16)+i)&1
    const draw=((parseInt(code.slice(0,2),16)&248)|((lane-1)<<1)|orientation).toString(16).padStart(2,'0')+code.slice(2,32)
    if(seen.has(draw))throw Error('发现重复开局')
    seen.add(draw)
    courses.push({map,lane,i,draw})
  }
  const versions=phase==='compare'?['11','12','21','22']:[phase==='first'?'11':'22']
  for(let ai=0;ai<seats.length;ai++)for(let bi=ai+1;bi<seats.length;bi++){
    const a=seats[ai],b=seats[bi]
    for(const {map,lane,i,draw} of courses){
      for(const version of versions){
        const ids=[a,b].map((s,index)=>s+(phase==='compare'?version[index]:''))
        for(const swap of [0,1]){
          const blue=ids[swap],red=ids[1-swap]
          list.push({no:list.length+1,phase,map,lane,draw,blue,red,swap,version,pair:a+b,sample:i+1})
        }
      }
    }
  }
  return list
}
export const commitment=(config,phase,key)=>sha(JSON.stringify([config,phase,key,plan(config,phase,key)]))
export function rank(games,seats){
  const board=Object.fromEntries(seats.map(id=>[id,{id,games:0,wins:0,draws:0,losses:0,points:0,penalties:0,net:0}]))
  const seen=new Set()
  if(games.length%2)throw Error('缺少换边局')
  for(let j=0;j<games.length;j+=2){
    const g=games[j],h=games[j+1]
    if(!g||!h||g.swap!==0||h.swap!==1||g.blue===g.red||g.blue!==h.red||g.red!==h.blue||
       g.map!==h.map||g.draw!==h.draw||g.lane!==h.lane||g.phase!==h.phase||g.version!==h.version)
      throw Error('未完成一组换边，暂不计分')
    const key=[g.phase,...[g.blue,g.red].sort(),g.draw,g.version].join('/')
    if(seen.has(key))throw Error('重复计分')
    seen.add(key)
    for(const r of [g,h])for(const side of [0,1]){
      const p=board[side?r.red:r.blue]
      if(!p||!Number.isInteger(r.points[side]))throw Error('席位或积分无效')
      p.games++;p.points+=r.points[side]
      p.penalties+=Number(r.faults.includes(side))
      p.net+=r.life[side]-r.life[1-side]
      if(r.verdict==='doubleFault')p.losses++
      else if(r.winner===null)p.draws++
      else if(r.winner===p.id)p.wins++
      else p.losses++
    }
  }
  const compare=(x,y)=>y.points-x.points||x.penalties-y.penalties||y.wins-x.wins||y.net-x.net
  const list=Object.values(board).sort(compare)
  for(const [i,r]of list.entries())r.rank=i&&!compare(r,list[i-1])?list[i-1].rank:i+1
  return list
}
export function matrices(rows){
  const scores={}
  for(const r of rows){
    const item=scores[r.pair]??={}
    const cell=item[r.version]??={games:0,wins:0,draws:0,losses:0,points:0,against:0}
    cell.games++;cell.points+=r.points[r.swap];cell.against+=r.points[1-r.swap]
    if(r.verdict==='doubleFault')cell.losses++
    else if(r.winner===null)cell.draws++
    else if(r.winner[0]===r.pair[0])cell.wins++
    else cell.losses++
  }
  return scores
}
