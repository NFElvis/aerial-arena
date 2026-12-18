import {readFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {register} from '../src/contest.ts'
import {assemble} from '../src/challengers.ts'
import {recordContest,encodeSortie,reviewSortie} from '../src/sortie.ts'

// From the paired six-map review. The player sees the original ruling
// and actual operations. No example program runs when opening the clip.
export async function courtExample(build){
  const body=await readFile(new URL('../examples/challenge/flight.template.js',import.meta.url),'utf8')
  const pilots=await Promise.all(['shear','wick'].map(id=>register(assemble(id,body))))
  const r=await recordContest(pilots,'coast','666b2c99f17cb91659c6e526777355b8',
    {...build,runtime:'Node '+process.version+' · '+process.platform+' '+process.arch})
  if(r.decision.failures.length)throw Error('裁判示例试赛未能完成')
  if(r.decision.score.tick<=9000||r.decision.score.end!==10800)throw Error('需要重新选择真实的加时判例')
  reviewSortie(r,build,false)
  return gzipSync(await encodeSortie(r)).toString('base64')
}
