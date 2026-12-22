// Share just the public simulator, docs and samples. Never copy a seat
// directory, a judge, a pilot program or files from an installed event.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {root,hash,localKernel,portable} from './artifact.mjs'
import {buildBundle} from '../invite/bundle.mjs'
import {zip} from '../invite/io.mjs'
import {flightMaterials} from '../duet/materials.mjs'
import {frozen} from '../invite/version.mjs'

const args=process.argv.slice(2)
if(args.length>1||args.some(a=>!/^--native(?:=linux|=win32)?$/.test(a)))
  throw Error('用法　npm run build:lab -- [--native | --native=linux | --native=win32]')
const kernel=args.length?localKernel(args[0].split('=')[1]):portable()
const name='flight-lab'+(kernel.native?'-'+kernel.platform+'-x64':'')
const {files}=await buildBundle(kernel)
const controls=readFileSync(join(root,'tools/duet/kit/CONTROLS.md'),'utf8').replaceAll('\r\n','\n')
flightMaterials(files,controls)
const allow=['physics.cjs','FLIGHT.md','NOTICE.txt','CONTROLS.md','examples/plan.cjs','examples/plan.json',
  'data/maps.json','data/trials.json','data/observation.json','data/weapons.json','data/aircraft.json']
const pack=Object.fromEntries(allow.map(k=>[k,files[k]]))
const version=frozen.engine
const platform=kernel.native?(kernel.platform==='win32'?'Windows x64':'Linux glibc x64'):'跨平台'
const info=kernel.native?'原生库和 physics.cjs 须放在同一目录。若平台、Node 版本或库文件不匹配，自动尝试内嵌的 Wasm。':
  'Rust 编译的 Wasm 已嵌入 physics.cjs，无需安装 Rust 或另行下载文件。'
pack['README.md']='# 苍穹竞技场 '+version+' · '+platform+' 离线推演\n\n'+
  '安装 Node.js 24，解压后在本目录运行以下命令。'+info+'\n\n'+
  '```sh\nnode -p "require(\'./physics.cjs\').backend"\nnode examples/plan.cjs\n```\n\n'+
  '第一条显示实际内核。第二条对比两条路线。详见 [FLIGHT.md](FLIGHT.md) 和 [CONTROLS.md](CONTROLS.md)。\n\n'+
  '本包只含公开模拟器、说明和示例。手册中的席位命令需要在正式发放的比赛目录内使用。已发放的席位继续使用随席工具。\n'
if(kernel.native)pack['arena-flight.node']=kernel.native
const dir=join(root,'dist',name)
for(const [key,value]of Object.entries(pack)){
  const file=join(dir,key)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,value)
}
const file=dir+'-'+version+'.zip',bytes=zip(pack)
writeFileSync(file,bytes)
console.log(file,bytes.length,'bytes',hash(bytes))
