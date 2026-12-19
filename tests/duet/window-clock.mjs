// For disposable test events only. Use Station's injected clock on recovery
// between two real launcher runs. No machine time or running process changes.
// This module and the test clock never enter any portable seat or host.
import {existsSync,readFileSync,realpathSync} from 'node:fs'
import {resolve,join,relative,isAbsolute} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {Station} from '../../tools/duet/station.mjs'
import {checkPilot} from '../../tools/invite/practice.mjs'
import {limits} from '../../tools/duet/timed-policy.mjs'

export async function resumeFixtureAtWindow(base,trial,phase){
  const cache=realpathSync(fileURLToPath(new URL('../../.cache/duet/',import.meta.url)))
  const dir=realpathSync(base),rel=relative(cache,dir)
  assert(!isAbsolute(rel)&&/^(rehearsal-\d+|windows-[a-zA-Z0-9]+)(-kit)?[\\/]/.test(rel)&&!rel.includes('..'))
  assert(['testing','portable'].includes(trial.name))
  assert(!existsSync(join(dir,'Work','relay','live')),'test station must be stopped')
  const config=JSON.parse(readFileSync(join(dir,'Judge','station.json'),'utf8'))
  assert.equal(config.session,trial.session)
  let now=0
  const station=new Station({dir,config,now:()=>now,run:(op,{file})=>{
    assert.equal(op,'check');return checkPilot(file)
  }})
  assert.equal(station.phase,phase)
  assert(!station.current.closed&&station.current.start)
  now=station.current.start+limits[phase].finishAfterMinutes*60000
  await station.resume()
  const status=station.status()
  assert.equal(status.canFinish,true)
  assert.equal(status.seconds,phase==='first'?600:180)
  assert.equal(status.closed,null)
  assert(!existsSync(station.sealPath()))
}
