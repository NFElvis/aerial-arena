import {builtinPilot} from './builtin-pilot.mjs'
import {exhibitions} from '../src/cupCast.ts'
import {readFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {register} from '../src/contest.ts'
import {format,parse} from '../src/pilotFile.ts'
import {edition,rulesId,LIMIT,EXTRA} from '../src/contestRules.ts'
import {recordContest,encodeSortie,reviewSortie} from '../src/sortie.ts'

// A real exhibition between two frozen academy pilots. Use their original
// equipment and code with new exhibition identities under today's referee.
// Tuning the active squad must not silently change a judging lesson.
async function veteran(jet){
  const text=await readFile(new URL('../examples/aces/'+jet+'.pilot.js',import.meta.url),'utf8')
  const {meta,source,errors}=await parse(text)
  if(!meta||errors.length)throw Error('无法读取初代飞行员 '+jet)
  return register(format({...meta,callsign:meta.callsign+'·初代',engine:edition,rules:rulesId},source))
}

export async function courtExample(build){
  const pilots=await Promise.all(['orca','volt'].map(veteran))
  const r=await recordContest(pilots,'fjord','7d66e286fa33e153b1eeb4341ed2c1ef',
    {...build,runtime:'Node '+process.version+' · '+process.platform+' '+process.arch})
  if(r.decision.failures.length)throw Error('裁判示例试赛未能完成')
  if(r.decision.score.tick<=LIMIT||r.decision.score.end!==LIMIT+EXTRA)throw Error('需要重新选择真实的加时判例')
  reviewSortie(r,build,false)
  return gzipSync(await encodeSortie(r)).toString('base64')
}

// Both seat orders are played and verified on every build. Only the
// entrants and draw are curated. The current referee determines the scores.
export async function broadcastExample(build){
  const programmes={}
  for(const [id,{pilots,draw}] of Object.entries(exhibitions)){
    const [a,b]=await Promise.all(pilots.map(p=>register(builtinPilot(p))))
    const records=[]
    for(const pair of [[a,b],[b,a]]){
      const r=await recordContest(pair,'city',draw,{...build,runtime:'Node '+process.version})
      if(r.decision.failures.length)throw Error('转播示例未能完成 '+id)
      reviewSortie(r,build,false)
      records.push({gzip:gzipSync(await encodeSortie(r)).toString('base64'),points:r.decision.score.points})
    }
    programmes[id]=records
  }
  return programmes
}
