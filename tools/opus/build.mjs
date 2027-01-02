import {build} from 'esbuild'
import {readFileSync,mkdirSync,existsSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {zipSync} from '../../.cache/zip/node_modules/fflate/esm/index.mjs'
import {digest} from '../trial15b/seat.mjs'
import assert from 'node:assert/strict'

const out=resolve(process.argv[2])
assert(!existsSync(out),'请选择新目录')
const kit='dist/raid-practice-r15b'
const files={},sha={}
const clean=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n').trimEnd()+'\n'
for(const [file,hash] of Object.entries({
  'engine.mjs':'d421d039a24ec2bda4ac00deb2a4ccb4939189106b71a9ce9cc373f69a785c4d',
  'train.mjs':'30f6e7f2e4e5e793a24df0c2e32e3514cbcd83315159a7d5390cdc9e57b55de0'})){
 const name='kit/'+file
 files[name]=readFileSync(join(kit,'tools/raid',file))
 assert.equal(digest(files[name]),hash)
 sha[name]=hash
}
for(const n of ['FLIGHT.md','main.js','team.json'])files[n]=Buffer.from(clean('tools/trial15b/public/'+n))
files['kit/LICENSE.txt']=Buffer.from(clean(kit+'/第三方许可.txt')+'\nfflate 0.8.2\n'+clean('.cache/zip/node_modules/fflate/LICENSE'))
const header=clean('tools/trial15b/RULES.md').split('## 工具')[0]
files['RULES.md']=Buffer.from(header.replace('每队两机，单轮循环。另三支固定陪测队单列战绩。','每队两机。主办方收卷后统一对阵，练习成绩不计入比赛。').replace('单文件写入最多 400 万字符。','')+clean('tools/opus/rules.md'))
const code=await build({
  entryPoints:['tools/opus/cli.mjs'],bundle:true,platform:'node',target:'node22',format:'esm',write:false,
  alias:{fflate:resolve('.cache/zip/node_modules/fflate/esm/browser.js')},
  define:{GUEST_FILES:JSON.stringify(Buffer.from(zipSync(files)).toString('base64')),KIT_SHA:JSON.stringify(sha)},
  minifySyntax:true,legalComments:'inline',charset:'utf8'
})
assert.equal(code.outputFiles.length,1)
const body=code.outputFiles[0].text
assert(!body.includes('D:/AI-Projects')&&!body.includes('D:\\AI-Projects')&&!body.includes('夜雾'))
mkdirSync(out)
writeFileSync(join(out,'arena.mjs'),body)
writeFileSync(join(out,'发给Claude的提示词.txt'),Buffer.concat([Buffer.from([239,187,191]),Buffer.from(clean('tools/opus/prompt.txt'))]))
console.log('包校验',digest(body),Buffer.byteLength(body))
