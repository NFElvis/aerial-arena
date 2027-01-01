// Included in the portable R11 trainer. No npm install or network needed.
import {mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {settings,batch} from './train.mjs'
async function match(){
  process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
  const [games='10',seed='41077',blue='2',red='3',map,seconds]=process.argv.slice(2)
  const raid=red==='ace'||red==='elite'
  const edition='R11'
  const rule=raid&&edition==='R13'?'R12':edition
  const spec=['--rules',rule,'--games',games,'--seed',seed,'--team',blue,'--all','选手/蓝队.js','--save','首局.raid.json']
  if(map!==undefined)spec.push('--map',map)
  if(seconds!==undefined)spec.push('--seconds',seconds)
  if(raid)spec.push('--boss',red)
  else spec.push('--red',red,'--redAll','选手/红队.js')
  const options=await settings(spec)
  const title=raid?blue+' 机挑战'+(red==='elite'?'极限':'')+'余烬':blue+' 对 '+red+' 编队对战'+(options.config.map?'　'+options.config.map:'')
  console.log('苍穹竞技场　'+rule+'　'+title+'　开局 '+seed+' 起，共 '+games+' 局。')
  console.log(raid?'蓝队全席使用「选手/蓝队.js」。':'蓝队和红队分别使用「选手/蓝队.js」与「选手/红队.js」。')
  const {report,tape}=await batch(options,(i,n)=>{if(i%5===0||i===n)console.log('完成 '+i+'/'+n)})
  const {rows,summary:s,timing:t}=report
  const folder=join('练习记录',new Date().toISOString().replace(/[-:]/g,'').replace(/T/,'-').slice(0,15)+'-'+blue+'v'+red+'-'+process.pid)
  await mkdir('练习记录',{recursive:true})
  await mkdir(folder)
  const tag=i=>i===0?(raid?'余烬':'红 1'):i<=+blue?'蓝 '+i:'红 '+(i-blue+1)
  const save=(name,body)=>writeFile(join(folder,name),body,{flag:'wx'})
  const lines=['苍穹竞技场　'+rule+'　'+title,'开局 '+seed+' 至 '+rows.at(-1).seed+'，每局上限 '+report.config.limit/60+' 秒','',
    '蓝队 '+s.wins+' 胜 '+s.losses+' 负 '+s.draws+' 平，全员生还获胜 '+s.teamIntact+' 局',
    '战斗时长中位数 '+s.medianSeconds+' 秒，打到时限 '+s.atLimit+' 局，发生误伤 '+s.friendlyFireGames+' 局',
    '实耗 '+t.elapsedSeconds+' 秒，含首局录像复算。','',
    ...s.planes.map(p=>tag(p.id)+'　存活 '+p.survived+' 局，平均机况 '+p.meanLife+'，场均输出 '+p.meanDamage+'，场均误伤 '+p.meanFriendly),
    '','打开游戏中的「战斗录像」，可导入同目录的「首局.raid.json」。']
  const tab=['开局\t胜负\t时长（秒）\t'+s.planes.map(p=>tag(p.id)+'机况').join('\t'),
    ...rows.map(r=>[r.seed,r.reason,r.seconds,...r.planes.map(p=>p.life)].join('\t'))]
  await Promise.all([save('首局.raid.json',JSON.stringify(tape)+'\n'),save('逐局.json',JSON.stringify(report)+'\n'),
    save('练习战报.txt','\uFEFF'+[...lines,'',...tab].join('\r\n')+'\r\n'),
    ...[...new Map(options.pilots.map(p=>[p.name,p.source]))].map(([name,source])=>save(name,source))])
  console.log(lines.join('\n')+'\n\n已保存到 '+folder)
}
match().catch(e=>{console.error('练习未完成，'+String(e.message).slice(0,400));process.exitCode=1})
