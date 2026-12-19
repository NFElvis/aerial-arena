import {existsSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {safeLabel} from '../../tools/invite/io.mjs'
import {exercise} from './harness.mjs'

const args=process.argv.slice(2),full=args.includes('--full')
const name=safeLabel(args.find(a=>!a.startsWith('--'))??'rehearsal-'+Date.now())
const dir=join(fileURLToPath(new URL('../../versions/invitations/',import.meta.url)),name)
if(existsSync(dir))throw Error('请使用一个新的演练编号')
mkdirSync(dir,{recursive:true})
const log=(...args)=>console.log(new Date().toISOString().slice(11,19),...args)
log('rehearsing',dir)
const result=await exercise(dir,{name,full,log,jobs:full?6:4})
log('all checks passed',JSON.stringify(result))
