// Loaded ONLY in the disposable fixture controller subprocess. The OS clock,
// production command, signed packages and operator's event remain untouched.
import {existsSync,realpathSync,readFileSync} from 'node:fs'
import {relative,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {isMainThread} from 'node:worker_threads'
if(isMainThread){
const cache=realpathSync(fileURLToPath(new URL('../../.cache/duet/',import.meta.url)))
const where=relative(cache,realpathSync(process.cwd()))
assert.match(where,/^director-[a-zA-Z0-9]+[\\/]work[\\/]AA-Seat-[ABCD]$/)
assert.equal(process.argv[1],resolve('Judge/station.cjs'))
const cert=JSON.parse(readFileSync('../主办台/赛前承诺.txt','utf8'))
assert.equal(cert.name,'rehearsal')
assert.equal(JSON.parse(readFileSync('Judge/station.json','utf8')).session,cert.session)
const clock=Date.now
const first=cert.limits.first.finishAfterMinutes+1,final=cert.limits.final.finishAfterMinutes+1
Date.now=()=>clock()+60000*(existsSync('Work/final.window')?first+final:existsSync('Work/first.window')?first:0)
}
