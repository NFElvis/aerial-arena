import {build} from 'esbuild'
import {writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {jetIds} from '../../src/fleet.ts'
import {energyRevision} from '../../src/energy.ts'
import {step,HZ} from '../../src/core.ts'
import {energyFlight} from './energy-plugin.mjs'
import {mouseTurn,reverse,sprint} from './measure.mjs'

// Use the browser's explicit practice entry, not a second implementation
// of the load and drag curves. The tournament runner is never modified.
const compiled=await build({absWorkingDir:fileURLToPath(new URL('../../',import.meta.url)),
  entryPoints:['src/practiceFlight.ts'],plugins:[energyFlight],
  format:'esm',target:'es2022',write:false,bundle:true})
export const flight=await import('data:text/javascript;base64,'+
  Buffer.from(compiled.outputFiles[0].contents).toString('base64'))

export function measureEnergy(){
  const trial=flight.practiceStep
  const turn=(jet,kmh,fn)=>mouseTurn(jet,1500,kmh,180,1,fn)
  const samples=jetIds.map(jet=>({
    jet,heightM:1000,gain3Kmh:sprint(jet,1000,666,false,trial).gain,
    slow180Sec:mouseTurn(jet,1000,450,180,1,trial).seconds,
    exit180Kmh:mouseTurn(jet,1000,666,180,1,trial).exit,
    mouseReverseTicks:reverse(jet,1000,666,1,true,trial)
  }))
  const turns=jetIds.flatMap(jet=>[550,800,916,1050].map(kmh=>({
    jet,kmh,heightM:1500,original:turn(jet,kmh,step),trial:turn(jet,kmh,trial)
  })))
  return {revision:energyRevision,hz:HZ,samples,turns}
}

if(import.meta.main){
  const report=measureEnergy()
  console.table(report.samples)
  console.table(report.turns.map(({jet,kmh,original:a,trial:b})=>({
    jet,kmh,oldSec:a.seconds,sec:b.seconds,oldExit:a.exit,exit:b.exit
  })))
  if(process.argv.includes('--write')){
    const name='energy-'+energyRevision.toLowerCase()+'.json'
    await writeFile(new URL('../../docs/reports/'+name,import.meta.url),
      JSON.stringify(report,null,2)+'\n')
  }
}
