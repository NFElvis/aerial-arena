import {assemble} from '../src/challengers.ts'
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

// Two seat orders from the Victoria Harbour exhibition. The draw is fixed,
// but every build uses the current flight engine and verifies both tapes.
export async function broadcastExample(build){
  const template=await readFile(new URL('../examples/challenge/flight.template.js',import.meta.url),'utf8')
  const pilots=await Promise.all(['wick','echo'].map(id=>register(assemble(id,template))))
  const records=[]
  for(const pair of [pilots,[pilots[1],pilots[0]]]){
    const r=await recordContest(pair,'city','164a317a71b27154f5de2d4f50ffc089',{...build,runtime:'Node '+process.version})
    if(r.decision.failures.length)throw Error('转播示例未能完成')
    reviewSortie(r,build,false)
    records.push({gzip:gzipSync(await encodeSortie(r)).toString('base64'),points:r.decision.score.points})
  }
  return records
}
