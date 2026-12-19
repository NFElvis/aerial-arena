// Create a fresh, one-use pair. Deliberately no command to reset seats.
import {resolve,join,dirname,relative,isAbsolute} from 'node:path'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
import {safeLabel} from '../invite/io.mjs'
import {prepare} from './pack.mjs'
import {need} from './files.mjs'

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..')
const positional=[],options={}
for(const arg of process.argv.slice(2)){
 const m=/^--(seats|jobs)=(\d+)$/.exec(arg)
 if(m)options[m[1]]=Number(m[2])
 else if(arg.startsWith('--'))throw Error('参数只支持 --seats=人数 和 --jobs=并行数')
 else positional.push(arg)
}
const [id,folder,file]=positional
need(positional.length<=3,'多余的参数')
need(id&&folder,'用法　node tools/duet/setup.mjs <新赛事号> <全新输出目录> [Node许可文本] [--seats=8] [--jobs=4]')
const name=safeLabel(id),dir=join(root,'versions','duets',name),work=resolve(folder)
const rel=relative(root,work)
need(isAbsolute(rel)||rel.startsWith('..\\')||rel.startsWith('../'),'请把选手和主办台目录放在游戏仓库以外')
need(!existsSync(work)&&!existsSync(dir),'已经存在该场次或工作区，拒绝覆盖')
const meta=await prepare({name,work,dir,license:file,count:options.seats,jobs:options.jobs})
console.log(meta.seats.length+' 席均未开钟。首先打开 '+join(meta.work,'先看这里.html'))
console.log('开发材料校验值 '+meta.kitHash)
