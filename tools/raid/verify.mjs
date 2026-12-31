// Run only after reviewing the checkout. The director and partner tests
// execute local modules. Use an isolated workspace without private materials.
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {globSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {buildEngine} from './train.mjs'
import {createHash} from 'node:crypto'
const cwd=fileURLToPath(new URL('../../',import.meta.url))
process.chdir(cwd)
function run(label,...args){
  console.log('\n· '+label)
  execFileSync(process.execPath,args,{cwd,windowsHide:true,stdio:'inherit'})
}
run('类型检查','node_modules/typescript/bin/tsc','--noEmit')
run('R1 试玩构建','tools/raid/build.mjs')
run('R2 日蚀行动构建','tools/raid/build.mjs','--r2')
run('R3 黑日决战构建','tools/raid/build.mjs','--r3')
run('R4 最后一课构建','tools/raid/build.mjs','--r4')
run('R5 迎头决战构建','tools/raid/build.mjs','--r5')
run('R6 余烬构建','tools/raid/build.mjs','--r6')
run('R7 余烬构建','tools/raid/build.mjs','--r7')
run('R8 余烬构建','tools/raid/build.mjs','--r8')
run('R9 余烬构建','tools/raid/build.mjs','--r9')
run('R10 协同构建','tools/raid/build.mjs','--r10')
run('R11 破阵构建','tools/raid/build.mjs','--r11')
run('R12 回锋构建','tools/raid/build.mjs','--r12')
run('从 Git 源码重建工作台','tools/raid/workbenches.mjs')
run('独立练习包','tools/raid/kit.mjs')
run('R2 独立练习包','tools/raid/kit.mjs','--r2')
run('R3 独立练习包','tools/raid/kit.mjs','--r3')
run('R4 独立练习包','tools/raid/kit.mjs','--r4')
run('R5 独立练习包','tools/raid/kit.mjs','--r5')
run('R6 独立练习包','tools/raid/kit.mjs','--r6')
run('R7 独立练习包','tools/raid/kit.mjs','--r7')
run('R8 独立练习包','tools/raid/kit.mjs','--r8')
run('R9 独立练习包','tools/raid/kit.mjs','--r9')
run('R10 独立练习包','tools/raid/kit.mjs','--r10')
run('R11 独立练习包','tools/raid/kit.mjs','--r11')
run('R12 独立练习包','tools/raid/kit.mjs','--r12')
const digest=v=>createHash('sha256').update(v).digest('hex')
const kit=readFileSync(join(cwd,'dist/raid-practice/tools/raid/engine.mjs'))
assert.equal(digest(kit),digest(await buildEngine()),'练习包与源码的模拟引擎不一致')
for(const version of ['r2','r3','r4','r5','r6','r7','r8','r9','r10','r11','r12']){
  assert.equal(digest(readFileSync(join(cwd,'dist/raid-practice-'+version+'/tools/raid/engine.mjs'))),digest(kit),version+' 独立练习引擎不一致')
}
process.env.AA_R1_CHECK_DIST='1'
const specs=globSync(['tests/e8*.test.mjs','tests/raid/**/*.test.mjs']).sort()
assert.ok(specs.includes(join('tests','raid','sim.test.mjs')))
run('R1、E8 与协作接口复核','--test','--test-concurrency=3',...specs)
run('首届原档核验','cups/01/verify.mjs')
console.log('集成复核通过。练习引擎 SHA-256',digest(kit))
