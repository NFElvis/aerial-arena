// A user-supplied file is data for the pilot sandbox. It is never
// imported as a Node module. Each test starts with a fresh pilot per seat.
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {resolve,join,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import {buildEngine,loadEngine,settings,play,practiceRound} from './train.mjs'
const edition='R11'
const maps={coast:'云岬群岛',canyon:'赤砂峡谷',fjord:'霜脊峡湾',city:'维港',caldera:'熔火环礁',pillars:'天柱峰林'}
const root=fileURLToPath(new URL('../../',import.meta.url))

async function check(){
  const path=resolve(process.argv[2]??join(root,'选手/蓝队.js'))
  if(!/\.js$/i.test(path))throw Error('请选择 .js 程序文件')
  const name=basename(path),source=await readFile(path,'utf8')
  if(!source.trim()||source.length>32768)throw Error('程序长度须为 1 至 32768 个字符')
  const seed=process.argv[3]??'41077'
  const hasMaps=edition==='R13'||edition==='R14'||edition==='R15'||edition==='R15B'
  const regions=hasMaps?Object.keys(maps):['coast']
  const chosen=process.argv[4]
  if(chosen&&!regions.includes(chosen))throw Error('可选战区 '+regions.join('、'))
  const settingsFor=(blue,red,map)=>settings(['--rules',edition==='R13'&&typeof red!=='number'?'R12':edition,
    '--team',String(blue),'--seed',seed,...typeof red==='number'?['--red',String(red),
      ...hasMaps?['--map',map]:[]]:['--boss',red]])
  const plan=[]
  for(const blue of [1,2,3])for(const red of [1,2,3,'ace','elite'])for(const map of typeof red==='number'?(chosen?[chosen]:regions):['coast']){
    const {config}=await settingsFor(blue,red,map)
    const label=typeof red==='number'?(hasMaps?maps[map]+'　':'')+blue+' 对 '+red:blue+' 机挑战'+(red==='elite'?'极限':'普通')+'余烬'
    const seat=i=>i===0?'红 1':i<=blue?'蓝 '+i:'红 '+(i-blue+1)
    const pilots=[]
    for(let id=config.rivals?0:1;id<blue+(config.rivals?.length??1);id++)pilots.push({id,name,source})
    plan.push({label,config,pilots,seat})
  }
  const engine=await loadEngine(await buildEngine())
  const lines=['苍穹竞技场　'+edition+'　通用程序体检','文件 '+name+'　开局 '+seed,
    '普通对战双方和挑战者所有机位都使用这一份文件。每种阵容完整运行一局。','']
  const results=[]
  console.log(lines.join('\n'))
  for(const {label,config,pilots,seat} of plan){
    let status
    try{
      const {row}=await practiceRound(config,()=>play(engine,config,pilots,false))
      if(!pilots.every(p=>row.planes[p.id].usage?.calls>0))throw Error('有机位从未进行决策')
      status='通过　'+label+'　'+row.seconds+' 秒，'+pilots.length+' 席'+(row.hostRetry?'（主机超时重跑一次）':'')
      results.push({label,ok:true,config,row})
    }catch(e){
      const error=String(e.message).slice(0,300).replace(/^第 ([0-5]) 席/,(_,id)=>seat(+id)+' 号机')
      status='未通过　'+label+'　'+error
      results.push({label,ok:false,config,error})
    }
    console.log(status);lines.push(status)
  }
  const count=results.filter(r=>r.ok).length
  const summary='通过 '+count+' / '+results.length+' 种阵容。体检检查能否运行，输掉比赛也可以通过。单个开局无法覆盖所有战况。'
  lines.push('',summary)
  if(count<results.length)lines.push('请把失败的阵容、机位、步数和报错交给编写程序的 AI，修复后重新体检。')
  const dir=join(root,'练习记录','通用体检-'+Date.now()+'-'+process.pid)
  await mkdir(dir,{recursive:true})
  const save=(name,body)=>writeFile(join(dir,name),body,{flag:'wx'})
  await Promise.all([save('体检结果.txt','\uFEFF'+lines.join('\r\n')+'\r\n'),save('原程序.js',source),
    save('逐局.json',JSON.stringify({seed,name,results},null,2))])
  console.log('\n'+summary+'\n报告和程序快照已保存到 '+dir)
  if(count!==results.length)process.exitCode=2
}
check().catch(e=>{console.error('体检未完成，'+String(e.message).slice(0,250));process.exitCode=1})
