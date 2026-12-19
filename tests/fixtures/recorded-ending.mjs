// Last 39 real decisions of the archived 0.31 / 0.34 flights. Presentation
// tests need the exact impacts. Live matches and today's ace films always
// run the current airframes from the start. Never import this from the game.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {clone,step,BRAIN} from '../../src/core.ts'
import {installPointer,installTrial} from '../../tools/envelope/trials.mjs'

const clips=JSON.parse(readFileSync(new URL('./endings-v340.json',import.meta.url),'utf8'))
export function recorded(clip){
  const s=clone(clip.state),frames=[]
  try{
    // Preserve the recorded controller as well as the old airframe. Re-run
    // the actual inputs and collisions, without substituting a canned result.
    installTrial('B1')
    installPointer('input350')
    frames[s.tick]=clone(s)
    for(const action of clip.inputs)for(let i=0;i<BRAIN&&s.winner===null;i++){
      step(s,action)
      frames[s.tick]=clone(s)
    }
    assert.equal(s.tick,clip.end)
    assert.notEqual(s.winner,null)
    return frames
  }finally{installPointer();installTrial('C1')}
}
export function archivedEnding(map,seed){
  const clip=clips[map+'-'+seed]
  assert.ok(clip,`No recorded impact for ${map} ${seed}`)
  return recorded(clip)
}
