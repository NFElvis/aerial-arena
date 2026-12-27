import {compile} from './brain.ts'
import {compileAce} from './aceRuntime.ts'
import {recordContest} from './sortie.ts'
import {prepareFilm} from './cupArchive.ts'
import {webContest} from './webContest.ts'
import {budget} from './contestRules.ts'
let brain:Awaited<ReturnType<typeof compile>>
self.onmessage=async e=>{
  try {
    if(e.data.contest){
      const {players,leg,judge,film}=e.data.contest
      webContest.open=judge.pilotTools==='aa06'
      const record=await recordContest(players,leg.map,leg.draw,judge,tick=>self.postMessage({tick}))
      self.postMessage({record:film?await prepareFilm(record):record})
      return
    }
    // Only the host chooses a built-in. Neither a callsign nor the contents
    // of an imported .pilot.js can select a different execution budget.
    if(typeof e.data.source==='string'){
      // Only the host's packaged cup selection receives the exact contest
      // observation, seeded random stream, limits and metered AA helpers.
      webContest.open=e.data.builtIn===true&&Number.isInteger(e.data.cupSeed)
      brain=webContest.open?await compile(e.data.source,{competition:budget,randomSeed:e.data.cupSeed}):
        await (e.data.builtIn===true?compileAce:compile)(e.data.source)
    }
    let result=e.data.view?brain.tick(e.data.view):{}
    if(e.data.history)for(const view of e.data.history)result=brain.tick(view)
    self.postMessage({result})
  }catch(err){self.postMessage({error:String(err).slice(0,190)})}
}
