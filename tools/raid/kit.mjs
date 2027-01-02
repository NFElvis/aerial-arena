// Package a practice station without distributing Node, esbuild or npm.
// The engine bytes match train.mjs on this checkout. Only the engine loader
// is substituted in the trainer; its worker entry and QuickJS remain shared.
import {build} from 'esbuild'
import {isBuiltin} from 'node:module'
import {readFile,writeFile,mkdir,lstat,realpath} from 'node:fs/promises'
import {basename,dirname,join,resolve,relative} from 'node:path'
import {parseArgs} from 'node:util'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {flightGuide} from '../../src/raid/flightGuide.ts'
import {buildEngine} from './train.mjs'

const root=await realpath(fileURLToPath(new URL('../../',import.meta.url)))
const dist=join(root,'dist')
const {values:{out:requested,r2,r3,r4,r5,r6,r7,r8:only8,r9:only9,r10:only10,r11:only11,r12:only12,r13:only13,r14:only14,r15:only15,r15b:only15b,r15c:only15c,r15c1}}=parseArgs({options:{out:{type:'string'},r2:{type:'boolean'},r3:{type:'boolean'},r4:{type:'boolean'},r5:{type:'boolean'},r6:{type:'boolean'},r7:{type:'boolean'},r8:{type:'boolean'},r9:{type:'boolean'},r10:{type:'boolean'},r11:{type:'boolean'},r12:{type:'boolean'},r13:{type:'boolean'},r14:{type:'boolean'},r15:{type:'boolean'},r15b:{type:'boolean'},r15c:{type:'boolean'},r15c1:{type:'boolean'}}})
const r15c=r15c1||only15c,r15b=r15c||only15b,r15=r15b||only15,r14=r15||only14,r13=r14||only13,r12=r13||only12,r11=r12||only11,r10=r11||only10,r9=r10||only9,r8=r9||only8
const edition=s=>r8||r7||r6?s.replace(/\bR1\b/g,r15b?'R15B':r15?'R15':r14?'R14':r12?'R12':r11?'R11':r10?'R10':r9?'R9':r8?'R8':r7?'R7':'R6').replaceAll('折锋','余烬'):r5?s.replaceAll('R1','R5'):r4?s.replaceAll('R1','R4'):r3?s.replaceAll('R1','R3'):r2?s.replaceAll('R1','R2'):s
const out=resolve(root,requested??(r15c1?'dist/raid-practice-r15c1':r15c?'dist/raid-practice-r15c':r15b?'dist/raid-practice-r15b':r15?'dist/raid-practice-r15':r14?'dist/raid-practice-r14':r13?'dist/raid-practice-r13':r12?'dist/raid-practice-r12':r11?'dist/raid-practice-r11':r10?'dist/raid-practice-r10':r9?'dist/raid-practice-r9':r8?'dist/raid-practice-r8':r7?'dist/raid-practice-r7':r6?'dist/raid-practice-r6':r5?'dist/raid-practice-r5':r4?'dist/raid-practice-r4':r3?'dist/raid-practice-r3':r2?'dist/raid-practice-r2':'dist/raid-practice'))
const name=basename(out)
if(relative(dist,dirname(out))!==''||name.toLowerCase()==='raid'||
   !/^[\p{L}\p{N}][\p{L}\p{N} _-]*(?:\.[\p{L}\p{N}_-]+)*$/u.test(name)||name.endsWith(' ')||
   /^(con|prn|nul|aux|com[0-9]|lpt[0-9])($|\.)/i.test(name))
  throw Error('训练包只可写入 dist/ 下的独立子目录，示例 --out dist/raid-practice-final')
async function checkTarget(path,dir=true){
  let entry
  try{entry=await lstat(path)}catch(e){if(e.code==='ENOENT')return false;throw e}
  if(entry.isSymbolicLink()||relative(path,await realpath(path))!==''||
     (dir?!entry.isDirectory():!entry.isFile()||entry.nlink!==1))
    throw Error('训练包目标含链接或异常文件，已停止写入')
  return true
}
await checkTarget(dist)
if(await checkTarget(out)&&requested!==undefined)
  throw Error('指定的独立包目录已存在，请换一个新的 --out 路径，避免覆盖旧选手文件')
const read=f=>readFile(join(root,f),'utf8')
async function save(name,bytes,editable=false){
  const path=join(out,name)
  for(let dir=dirname(path);dir!==out;dir=dirname(dir))await checkTarget(dir)
  await checkTarget(path,false)
  await mkdir(dirname(path),{recursive:true})
  try{await writeFile(path,bytes,{flag:editable?'wx':'w'})}
  catch(e){if(!editable||e.code!=='EEXIST')throw e}
}
const text=s=>'\uFEFF'+s.replaceAll(/\r?\n/g,'\r\n')
const batch=(games,launch='kit-launch')=>[
  '@echo off',
  'setlocal DisableDelayedExpansion',
  'chcp 65001 >nul',
  'pushd "%~dp0" || exit /b 1',
  'set "NODE_OPTIONS="',
  'set "NODE_PATH="',
  'node -e "if(Number(process.versions.node.split(\'.\')[0])<24)process.exit(1)" >nul 2>&1',
  'if errorlevel 1 (',
  '  echo 请先安装 Node.js 24，并在重新打开的终端中确认 node -v 可用。',
  '  popd',
  '  pause',
  '  exit /b 1',
  ')',
  'node tools/raid/'+launch+'.mjs '+games,
  'set "code=%errorlevel%"',
  'popd',
  'pause',
  'exit /b %code%',
  ''
].join('\r\n')

function replace(s,needle,value){
  if(s.split(needle).length!==2)throw Error('独立包入口变化，请核对 '+needle.slice(0,50))
  return s.replace(needle,()=>value)
}
async function portableTrainer(){
  let source=await read('tools/raid/train.mjs')
  if(r15c)source=replace(source,"v.rules??'R1'","v.rules??'R15C'")
    .replace('.cache/r1.json','.cache/r15c.json')
    .replace('R1 编队练习','R15C 战术分化 · 自由对战与余烬').replace('（源码默认）','').replace('R15C 战术分化。','R15C 战术分化（本包默认）。')
  else if(r15b)source=replace(source,"v.rules??'R1'","v.rules??'R15B'")
    .replace('.cache/r1.json','.cache/r15b.json')
    .replace('R1 编队练习','R15B 双机战术 · 自由对战与余烬').replace('（源码默认）','').replace('R15B 双机战术。','R15B 双机战术（本包默认）。')
  else if(r15)source=replace(source,"v.rules??'R1'","v.rules??'R15'")
    .replace('.cache/r1.json','.cache/r15.json')
    .replace('R1 编队练习','R15 空战兵棋 · 自由对战与余烬').replace('（源码默认）','').replace('R15 空战兵棋。','R15 空战兵棋（本包默认）。')
  else if(r14)source=replace(source,"v.rules??'R1'","v.rules??'R14'")
    .replace('.cache/r1.json','.cache/r14.json')
    .replace('R1 编队练习','R14 并肩作战 · 自由对战与余烬').replace('（源码默认）','').replace('R14 并肩作战，','R14 并肩作战（本包默认），')
  else if(r13)source=replace(source,"v.rules??'R1'","v.rules??(red?'R13':'R12')")
    .replace('R1 编队练习','R13 全域空战 · 普通对战 R13 / 余烬 R12').replace('（源码默认）','')
  else if(r2||r3||r4||r5||r6||r7||r8)source=replace(source,"v.rules??'R1'",edition("v.rules??'R1'"))
    .replace('R1 编队练习',edition('R1 编队练习')).replace('（源码默认）','').replace(r12?'R12 回锋':r11?'R11 破阵':r10?'R10 协同纪元':r9?'R9 破局':r8?'R8 逆转':r7?'R7 余烬迎击':r6?'R6 余烬':r5?'R5 迎头决战':r4?'R4 最后一课':r3?'R3 黑日决战':'R2 日蚀行动',s=>s+'（本包默认）')
  const block=source.match(/export async function buildEngine\(\)\{[\s\S]*?\n\}/)?.[0]
  if(!block?.includes("import('esbuild')")||!block.includes('raidPhysics'))throw Error('练习引擎打包入口已变化')
  const contents=replace(source,block,
    "export async function buildEngine(){ return readFile(new URL('./engine.mjs',import.meta.url)) }")
    .replace('含引擎构建','含引擎载入')
  const packaged=await build({
    absWorkingDir:root,stdin:{contents,loader:'js',resolveDir:join(root,'tools/raid'),sourcefile:'train.mjs'},
    bundle:true,treeShaking:true,platform:'node',target:'node24',format:'esm',write:false,metafile:true,
    banner:{js:"import {createRequire as nodeRequire} from 'node:module';const require=nodeRequire(import.meta.url);"},
    minify:true
  })
  for(const file of Object.values(packaged.metafile.outputs))for(const dep of file.imports){
    if(dep.external&&!isBuiltin(dep.path))throw Error('独立包仍依赖外部模块 '+dep.path)
  }
  if(!Object.keys(packaged.metafile.inputs).some(p=>p.includes('quickjs-singlefile')))throw Error('未内嵌 QuickJS')
  return packaged.outputFiles[0].contents
}
const [engine,trainer,guide]=await Promise.all([buildEngine(),portableTrainer(),read('docs/raid/选手练习.md')])
const id=createHash('sha256').update(engine).digest('hex')
const names=['three','quickjs-emscripten-core','@jitl/quickjs-singlefile-cjs-release-sync','@jitl/quickjs-ffi-types']
const notices=await Promise.all(names.map(async name=>{
  const base='node_modules/'+name+'/'
  const pkg=JSON.parse(await read(base+'package.json'))
  return name+' '+pkg.version+'\n\n'+await read(base+'LICENSE')
}))
const quickStart=`苍穹竞技场　R1　选手练习包

只需系统已安装 Node.js 24。无需安装依赖，不启动浏览器，也不需要连接网络。
整个文件夹可单独移动。请放在有写入权限的目录中。

第一步　双击「一键练习10局.cmd」，先确认两架飞机都能完成训练。
第二步　在「练习记录」里打开最新一批的「练习战报.txt」。
第三步　把同目录的「首局.raid.json」导入同版 R1 游戏回放，看看两架飞机如何配合。
第四步　用文本编辑器修改「选手」里的「长机.js」和「僚机.js」。原始示例放在 examples/raid。
第五步　双击「一键练习100局.cmd」。每批都从开局 2401 开始，方便直接对照改动效果。

每批单独保存战报、完整逐局记录、首局输入录像和两份选手程序快照。
只想换一批开局时，可在本目录的终端执行下列命令。第一个数字为局数，第二个为起始编号。

node tools/raid/kit-launch.mjs 10 5801

要让内置驾驶员搭档、自选机体或导出其他局，请看 docs/raid/选手练习.md。
普通一键练习默认读「选手」目录。命令行示例默认读 examples/raid。使用自己的代码时请改成对应路径。
运行速度受机器负载和程序复杂度影响。仅供本地练习，成绩不计入正式比赛。

本版练习引擎的 SHA-256 文件指纹
${id}
`
const timedGuide=r8?replace(guide,'老版默认 150 秒，可设 1 至 180。R8 和 R9 默认及上限均为 240 秒','默认 240 秒，可设 1 至 240'):guide
const portableGuide=replace(timedGuide,
 '在游戏源码根目录使用 Node.js 24。首次安装依赖执行 `npm ci`。Windows PowerShell 如果限制 `npm.ps1`，用 `npm.cmd ci`。',
 '在练习包根目录使用系统的 Node.js 24。所有依赖已打包，无需安装 npm 依赖。')
 .replace('一次引擎构建','一次预编译引擎载入')
 .replace('每批只构建一次引擎','每批只载入一次预编译引擎')
 .replace('将示例复制到自己的练习目录。','可编辑的程序副本在 `选手/长机.js` 和 `选手/僚机.js`。双击一键练习脚本时读取这两个文件。')
 .replaceAll('../../src/','接口参考/').replaceAll('.ts)','.ts.txt)')
 .replaceAll('../../tools/raid/pilot.mjs','接口参考/pilot.mjs.txt')+
 (r8||r7?'\n\n### 散热反击\n\n余烬在视线内且散热舱打开时，`view.ventTicks` 给出剩余步数，每秒 60 步。散热时机身部分失去防护，直击发动机可穿透护甲。横切避开贯星后先检查地形和来弹，再决定回头或交给僚机。\n':'')+
 (r8?'\n### 咬尾练习\n\n运行 `node tools/raid/train.mjs --team 1 --pilot1 examples/raid/pursuit.js --games 5 --save .cache/pursuit.raid.json`，试试[追击示例](../../examples/raid/pursuit.js)。将 `--team 1` 改成 `--team 2`，就能带一架内置僚机。\n':'')

const forFormation=s=>r13?s.replaceAll('R11 破阵',r15b?'R15B 双机战术':r15?'R15 空战兵棋':r14?'R14 并肩作战':'R13 全域空战').replaceAll('R11',r15b?'R15B':r15?'R15':r14?'R14':'R13')
  .replace('跑 9 种普通战','跑六个战区 54 种普通战')
  .replace('所有练习都按 R13 规则','自由对战按 R13，余烬按 R12')
  .replace('红队人数或余烬难度。','红队人数或余烬难度。普通战还可以在最后追加战区代号和时限秒数，默认 coast 和 '+(r15b?150:240)+' 秒。')
  .replace('node tools/raid/formation-launch.mjs 10 41077 1 3','node tools/raid/formation-launch.mjs 10 41077 1 3 city 150')
  .replace('node tools/raid/train.mjs --team 2 --red 3','可选战区为 coast 云岬、canyon 赤砂、fjord 霜脊、city 维港、caldera 熔火、pillars 天柱。普通战时限 1 至 360 秒，余烬固定云岬且最长 240 秒。通用体检只测一个战区时，可把代号加在文件名和开局编号之后。\n\nnode tools/raid/train.mjs --map pillars --team 2 --red 3')
  :r12?s.replaceAll('R11 破阵','R12 回锋').replaceAll('R11','R12'):s
const wing14=r14?await read('examples/raid/wing14.js').catch(err=>{
  if(err.code!=='ENOENT')throw err
}):undefined
// The last function in the legacy source is an R10-only writing prompt.
const coopSource=r10?await read('src/raid/coop.ts'):''
const coopReference=r14?coopSource.split('export function buildAiPromptTemplate(')[0]:coopSource
const formation=`苍穹竞技场　R11 破阵　/　编队练习

使用本机 Node.js 24 直接运行，选手无需联网或安装其他依赖。游戏本身无需 Node.js。
① 把「给 AI 的驾驶指南.txt」发给参加挑战的 AI。示范程序在 examples/raid/flight.js。${r15b?'另附回钩 examples/raid/hook15b.js 和越岭 examples/raid/ridge15b.js。多人侧可选 --entry 与 --redEntry，分别是蓝、红队进场队形，可用 cruise 并列、cover 掩护、pincer 展开、trail 梯次。普通双机示例见「双机对练.cmd」。':''}${r15?'另附疾矢 examples/raid/lance15.js。将顶部 tactic 改为 brace，可试飞萤、猎隼、PPDDSSFF、叠羽的侧切打法。':''}${wing14?'另附 examples/raid/wing14.js，演示 R14 编队协同。':''}${r14?'\n真人 1 自由攻击、2 掩护、3 分进、4 求援、5 集火，O 切换双岚联动。程序读取 v.leaderId、v.order 和 v.requests。':''}
② 将生成的程序保存到「选手/蓝队.js」。普通对战的另一队使用「选手/红队.js」。
③ 先双击「通用程序体检.cmd」。它把蓝队.js 放到所有可编程席位，跑 9 种普通战和 6 种王牌战。报告列出未通过的阵容及报错。输赢不影响通过。也可以手动指定其他文件和开局。
node tools/raid/flight-check.mjs 选手/红队.js 41078

④ 双击「编队 2 对 3 练习.cmd」「编队 3 对 3 练习.cmd」或「通用双机挑战余烬.cmd」，默认 10 局。
⑤ 每批单独存入「练习记录」，包含战报、逐局数据、程序快照和首局录像。将首局录像导入游戏里的「战斗录像」查看。
也可在本目录的终端运行命令。依次传入局数、开局编号、蓝队人数、红队人数或余烬难度。

node tools/raid/formation-launch.mjs 10 41077 1 3
node tools/raid/formation-launch.mjs 100 88001 3 2
node tools/raid/formation-launch.mjs 10 81001 2 elite

双方人数各为 1 至 3，王牌使用 ace，极限王牌使用 elite。红蓝各取一份程序，在本队各席独立运行。
想让不同机位用不同程序，可以用下方的命令。具体挂载和动作字段见 docs/raid/选手练习.md 与根目录的驾驶指南。

node tools/raid/train.mjs --team 2 --red 3 --all 选手/蓝队.js --pilot2 选手/僚机.js --redAll 选手/红队.js --seed 41077 --games 5 --save 首局.raid.json --out 对局数据.json

旧版双机方式仍可用。「一键练习10局」和「一键练习100局」分别读「选手/长机.js」「选手/僚机.js」挑战余烬。
「双机极限100局」读取 examples/raid/pair.js 的两份独立实例。所有练习都按 R11 规则，不计正式赛果。

引擎 SHA-256 文件指纹
${id}
`
const formationGuide=`# R11 破阵 · 通用程序练习

${formation.slice(formation.indexOf('使用本机'),formation.indexOf('引擎 SHA-256'))}
## 统一驾驶接口

${flightGuide(undefined,r12,r13,r14,r15,r15b)}

## 配装和复盘

蓝队的 --kit1 至 --kit3 及红队的 --redKit1 至 --redKit3 分别指定机型、主炮、挂载和首选弹。--pilot1 和 --redPilot1 等单席程序优先于 --all 和 --redAll。省略程序的机位用内置驾驶员。
${guide.slice(guide.indexOf('机型有 '),guide.indexOf('## 选手接口'))}
训练报告中 winner 为 team 表示蓝队胜，boss 表示红队或余烬获胜，draw 表示平局。每席的 side 和 id 记录物理机位，0 为红方长机或余烬，1 至蓝方人数为蓝队，剩下是红方僚机。驾驶程序内仍使用上文的队内编号。

${r15b?'普通战默认 150 秒，余烬默认 240 秒。':'默认 240 秒。'}普通对战全歼对手获胜，超时比较两队剩余总机况占开局总机况的比例。挑战余烬需要时限内击落目标且至少一架队友存活。回放不含可执行驾驶程序。指定同名 --out 或 --save 文件会覆盖旧报告，双击练习每批另建目录。
`

if(r15c){
  await Promise.all([save('tools/raid/train.mjs',trainer),save('tools/raid/engine.mjs',engine)])
  await (await import('./r15c-kit.mjs')).kit({save,read,id,notices,guide:flightGuide(undefined,true,true,true,true,true,true)})
}else await Promise.all([
  save('tools/raid/train.mjs',trainer),save('tools/raid/engine.mjs',engine),
  save('先读我.txt',text(r11?forFormation(formation):edition(quickStart)+(r9?'\n双击「双机极限100局.cmd」可以复测双逆翎方案。此项使用 examples/raid/pair.js 的两份独立实例，从 87161 开始。长机下令，僚机侧切。它不读取「选手」里的程序。\n':'')+(r10?'\nR10 额外提供 examples/raid/coop-pair.js 双向协同示范（支持 radio 双向战术电台、allySight 数据链共享视野与 subsystems 子系统跟瞄）。也可直接贴进网页版「AI 僚机工坊」实时试飞。\n':''))),save('第三方许可.txt',text(notices.join('\n\n\n'))),
  save('docs/raid/选手练习.md',r11?forFormation(formationGuide):edition(portableGuide)+(r8?'\n\n本版时限默认 240 秒。越肩霜刃在起射前约 0.9 秒出现 frost 预警。断层爆点从预警时固定，布局会改变。以 view.bursts[].ticks 的剩余步数判断起爆时间，每秒 60 步。view.warning.ticks 仅表示发射前剩余步数。\n':r7||r6?'\n\n余烬的断层空爆在预警第一步固定爆点。view.warning.ticks 表示距发射的步数，view.bursts 在预警时即提供各爆点的 x、y、z、radius 和距爆炸的 ticks。每秒 60 步，约 3 秒内横切或拉起。预警还包括 lance、salvo 和 frost。\n':r5||r4?'\n\n最后一课中，view.warning 是本人收到的预警。kind 为 lance（贯星）、salvo（赤潮）、fence（断层）或 frost（霜刃）。ticks 为预计发射前剩余步数。view.bursts 是已布设且威胁自己的定时空爆区列表，包含 x、y、z、radius 和 ticks。每秒 60 步。\n':r3?'\n\n黑日决战中，当你的飞机被专武锁定时，view.warning 可读。kind 为 lance（贯星）、salvo（赤潮）、sun（日冕）或 frost（霜刃）。ticks 表示距离预计释放的模拟步数，每秒 60 步。攻击可能中断，目标位置与敌方未来动作不会随预警提供。\n':'')+(r10&&!r11?'\n\n### R10 双向协同与数据链接口\n\n- **双向电台**：任意友机可返回 `radio: { intent, focus, data, tag }`（限 160 字节），见 `接口参考/coop.ts.txt`。队友发送的电台在 `view.allies[].radio` 读取。\n- **队友实时态势**：`view.allies[]` 补充 `flares, boost, locked, visible, underThreat, incomingTime, radio`。\n- **数据链共享视野**：当 `!view.visible` 而队友可见 Boss 时，`view.allySight` 提供 `{ x, y, z, vx, vy, vz, age, from }`。\n- **Boss 公开态与子系统**：`view.boss` 给出 `{ stage, aimingAt, ventTicks, modules }`；可见时 `view.subsystems` 给出雷达/喷口/尾舵/发动机的坐标、相对角度与是否完好/暴露。\n':'')),
  save('一键练习10局.cmd',batch(10)),save('一键练习100局.cmd',batch(100)),
  save('tools/raid/train-compare.mjs',await read('tools/raid/train-compare.mjs')),
  save('tools/raid/kit-launch.mjs',edition(await read('tools/raid/kit-launch.mjs'))),
  ...(r11?[
    save('给 AI 的驾驶指南.txt',text(flightGuide(undefined,r12,r13,r14,r15,r15b))),
    save('examples/raid/flight.js',await read('examples/raid/flight.js')),
    ...(r15b?await Promise.all(['hook15b','ridge15b'].map(async name=>save('examples/raid/'+name+'.js',await read('examples/raid/'+name+'.js')))):[]),
    ...(r15?[save('examples/raid/lance15.js',await read('examples/raid/lance15.js'))]:[]),
    ...(wing14?[save('examples/raid/wing14.js',wing14)]:[]),
    save('选手/蓝队.js',await read('examples/raid/flight.js'),true),
    save('选手/红队.js',await read('examples/raid/flight.js'),true),
    save('tools/raid/formation-launch.mjs',forFormation(await read('tools/raid/formation-launch.mjs'))),
    save('tools/raid/flight-check.mjs',forFormation(await read('tools/raid/flight-check.mjs'))),
    save('通用程序体检.cmd',batch('','flight-check')),
    ...(r15b?[save('双机对练.cmd',batch('10 41077 2 2','formation-launch'))]:[]),
    save('编队 2 对 3 练习.cmd',batch('10 41077 2 3','formation-launch')),
    save('编队 3 对 3 练习.cmd',batch('10 41077 3 3','formation-launch')),
    save('通用双机挑战余烬.cmd',batch('10 2401 2 ace','formation-launch'))
  ]:[]),
  ...(r10?[save('examples/raid/coop-pair.js',await read('examples/raid/coop-pair.js')),save('docs/raid/接口参考/coop.ts.txt',coopReference)]:[]),
  ...(r9?[save('examples/raid/pair.js',await read('examples/raid/pair.js')),save('双机极限100局.cmd',batch('100 87161 --pair'))]:[]),
  ...(r8?[save('examples/raid/pursuit.js',await read('examples/raid/pursuit.js'))]:[]),
  ...['programAction.ts','contestView.ts','contestRules.ts','pilot.mjs'].map(async file=>
    save('docs/raid/接口参考/'+file+'.txt',await read((file==='pilot.mjs'?'tools/raid/':'src/')+file))),
  ...['leader','wing'].map(async (name,i)=>{
    const file='examples/raid/'+name+'.js',source=await read(file)
    await save(file,source);await save('选手/'+(i?'僚机':'长机')+'.js',source,true)
  })
])
console.log((r15c?'R15C · ':r15b?'R15B · ':r15?'R15 · ':r14?'R14 · ':r13?'R13 · ':edition('R1 · '))+relative(root,out)+'/ · 引擎与练习工具 '+((engine.length+trainer.length)/1048576).toFixed(2)+' MiB · '+id)
