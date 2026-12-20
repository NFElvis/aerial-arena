// Organiser only. The three school programs ship as compressed game
// resources. Like the regular aces they are never bundled into Work.
import {readFileSync} from 'node:fs'
import {inflateRawSync} from 'node:zlib'
import {builtinPilot} from '../builtin-pilot.mjs'
import {drills} from './roster.mjs'

export function school(){
  const files=JSON.parse(readFileSync(new URL('./drills.json',import.meta.url),'utf8'))
  const aces={circle:'wick',pressure:'bell'}
  return Object.fromEntries(drills.map(id=>[id,Object.hasOwn(aces,id)
    ?builtinPilot(aces[id])
    :inflateRawSync(Buffer.from(files[id],'base64'),{maxOutputLength:131072}).toString('utf8')]))
}
