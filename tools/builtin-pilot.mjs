import {readFileSync} from 'node:fs'
import {assemble,isChallenger,isCompetitive,opponents} from '../src/challengers.ts'

// Match the browser's text imports. Resolve only published ids, never a
// caller-supplied path. The arena template is for regulars alone.
const text=path=>readFileSync(new URL('../examples/'+path,import.meta.url),'utf8')
export function builtinPilot(id){
  if(isChallenger(id))return assemble(id,text('challenge/flight.template.js'))
  if(isCompetitive(id))return text('challengers/'+id+'.pilot.js')
  throw Error('未知王牌，请选 '+opponents.join(' / '))
}
