// Regenerate both Git-source previews in a dedicated directory. Never read
// back local work from dist/ally-lab, dist/director-lab or the handed-out ZIP.
import {execFileSync} from 'node:child_process'
import {mkdir,copyFile,readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../../',import.meta.url))
const out=join(root,'dist','raid-labs')
await mkdir(out,{recursive:true})
function run(path,...args){
  execFileSync(process.execPath,[path,...args],{cwd:root,stdio:'inherit',windowsHide:true})
}
run('tools/raid/ally-lab.mjs','--from-source')
run('tools/raid/director-lab.mjs','--from-source')
for(const [src,dest] of [['boss-lab/行岳.js','行岳工作台/行岳.js'],['director-lab/director.mjs','导播工作台/director.mjs']]){
  assert.deepEqual(await readFile(join(out,dest)),await readFile(join(root,'examples',src)),dest)
}
run(join(out,'导播工作台/check.mjs'))
await copyFile(join(root,'docs/raid/协作入口.html'),join(out,'先打开这里.html'))
await copyFile(join(root,'docs/raid/协作任务书.md'),join(out,'协作任务书.txt'))
console.log('两份源码预览已刷新。打开 dist/raid-labs/先打开这里.html。改动请保存在 examples/。')
