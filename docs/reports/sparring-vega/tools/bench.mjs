// Bench one pilot file against a built-in ace id or another .pilot.js, using the event's sealed AA-enabled runner.
// usage: node bench.mjs <repoDir> <cupDir> <pilotFile> <aceId|other.pilot.js> <samplesPerLane> <salt>
// Games = 6 maps x 4 lanes x samples x 2 sides. Prints one JSON line {W,D,L,byMap,reasons}.
import {readFileSync} from 'node:fs'
import {createHmac} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
const [repo,cup,file,ace,samplesArg='2',salt='gen1']=process.argv.slice(2)
const u=p=>pathToFileURL(join(repo,p)).href
const {register}=await import(u('src/contest.ts'))
const {builtinPilot}=await import(u('tools/builtin-pilot.mjs'))
const {loadRunner}=await import(u('tools/duet/open/host.mjs'))
const {analyse}=await import(u('tools/invite/review.mjs'))
const ev=JSON.parse(readFileSync(join(cup,'private/event.json'),'utf8'))
const judge=ev.judge
const run=loadRunner(cup,judge).recordContest
const me=await register(readFileSync(file,'utf8'))
const op=await register(ace.endsWith('.js')?readFileSync(ace,'utf8'):builtinPilot(ace))
const key=createHmac('sha256','bench').update(salt).digest('hex')
const hash=d=>createHmac('sha256',key).update(d).digest('hex')
const maps=ev.config.maps,lanes=ev.config.lanes,samples=+samplesArg
const res={ace,games:0,W:0,D:0,L:0,crashMine:0,crashTheirs:0,byMap:{},reasons:{}}
let no=0
for(const map of maps)for(const lane of lanes)for(let i=0;i<samples;i++){
  const prefix=['S1','first',map,lane].join('/'),code=hash(prefix+'/'+i)
  const orientation=(parseInt(hash(prefix+'/end').slice(0,2),16)+i)&1
  const draw=((parseInt(code.slice(0,2),16)&248)|((lane-1)<<1)|orientation).toString(16).padStart(2,'0')+code.slice(2,32)
  for(const swap of [0,1]){
    const pair=swap?[op,me]:[me,op],mine=swap
    const r=await run(pair,map,draw,judge,()=>{})
    const g={no:++no,map,lane,draw,blue:swap?'X':'A',red:swap?'A':'X',swap}
    const {summary,events}=analyse(r,g,{detail:false})
    const w=r.decision.score.winner
    const k=w===2?'D':w===mine?'W':'L'
    res[k]++;res.games++
    const m=res.byMap[map]??={W:0,D:0,L:0};m[k]++
    const reason=summary.reason;res.reasons[k+':'+reason]=(res.reasons[k+':'+reason]??0)+1
  }
}
console.log(JSON.stringify(res))
