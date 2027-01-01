// Build the two pages and the R12 kit separately. Give this script a new directory.
// Both file: links are relative to the exact Chinese names below.
import {existsSync,readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,constants} from 'node:fs'
import {resolve,dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../../',import.meta.url))
const [out,film,report]=process.argv.slice(2)
if(!out)throw Error('请指定全新的成品目录，可选第二个参数为实录文件，第三个参数为五机实测网页。')
const dir=resolve(out)
assert.ok(!existsSync(dir),'成品目录已存在，不覆盖')
const hub=join(root,'dist/raid-r121/index.html'),classic=join(root,'dist/classic-r121/index.html')
const kit=join(root,'dist/raid-practice-r12')
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const instructions=readFileSync(join(root,'docs/raid/R12.1-PLAY.txt'),'utf8').trim()
for(const [file,flag] of [[hub,'classicHigh'],[classic,'exitArena121']]){
 const html=readFileSync(file,'utf8')
 assert.ok(html.includes(flag)&&html.includes('AA-R12.1-sight')&&html.includes('orbit121'),'请使用 --r121 构建两个版本')
}
const engine=digest(join(kit,'tools/raid/engine.mjs'))
assert.equal(engine,'9435b0d0a24fa654f48b3e9ddf111c4277cd7ce91bbc3967431ead2f0f004f52','编队练习与 R12 规则不一致')
const list=[[hub,'苍穹竞技场.html'],[classic,'飞行中心/经典飞行.html']]
function files(from,to){
 for(const e of readdirSync(from,{withFileTypes:true})){
   const src=join(from,e.name),dst=join(to,e.name)
   if(e.isDirectory())files(src,dst)
   else{assert.ok(e.isFile());list.push([src,dst])}
 }
}
files(kit,'编队练习')
if(film)list.push([resolve(film),'飞行实测/环视飞控实录.mp4'])
if(report)list.push([resolve(report),'飞行实测/五机对照.html'])
for(const [src] of list)assert.ok(existsSync(src),src)
mkdirSync(dir)
for(const [src,dst] of list){
 const dest=join(dir,dst)
 mkdirSync(dirname(dest),{recursive:true})
 copyFileSync(src,dest,constants.COPYFILE_EXCL)
 const sum=digest(src)
 assert.equal(sum,digest(dest),dst)
 if(!dst.startsWith('编队练习'))console.log(dst,sum)
}
const see=film?'\n\n「飞行实测」内的实录可直接看右后转向、同开局斜下对照和向上越顶。'+(report?'打开「五机对照.html」可以切换机型、工况和实录章节。':''):''
writeFileSync(join(dir,'先看这里.txt'),'\ufeff'+(instructions+see+'\n').replace(/\r?\n/g,'\r\n'),{flag:'wx'})
console.log('已校验',list.length,'份成品文件，另附试玩说明。编队引擎',engine)
