// Copied into the R1 offline kit. Keep the shell wrappers small and ASCII-safe.
// All mutable files live next to the kit. Each run snapshots its actual inputs.
import {mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {settings,batch} from './train.mjs'

async function practice(){
  process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
  const games=process.argv[2]??'10',seed=process.argv[3]??'2401'
  const pair=process.argv[4]==='--pair'
  const kit='raven:laser:RRRRSSFF:comet'
  const team=pair?['--boss','elite','--kit1',kit,'--kit2',kit,
    '--pilot1','examples/raid/pair.js','--pilot2','examples/raid/pair.js']:
    ['--boss','ace','--pilot1','选手/长机.js','--pilot2','选手/僚机.js']
  const options=await settings(['--games',games,'--seed',seed,'--team','2',...team,'--save','首局.raid.json'])
  console.log('苍穹竞技场  /  R1 编队练习')
  console.log((pair?'双逆翎挑战极限余烬，开局 ':'隼影与逐电挑战折锋，开局 ')+seed+' 起，共 '+options.games+' 局，使用 '+options.workers+' 个线程。')
  console.log('两份程序已读入，当前批次使用同一份代码。')
  const {report,tape}=await batch(options,(i,n)=>{
    if(i===n||i%Math.max(1,Math.floor(n/10))===0)console.log('完成 '+i+' / '+n)
  })
  const {summary:s,timing:t,rows}=report
  const now=new Date(),pad=n=>String(n).padStart(2,'0')
  const local=now.getFullYear()+pad(now.getMonth()+1)+pad(now.getDate())+'-'+pad(now.getHours())+pad(now.getMinutes())+pad(now.getSeconds())
  const folder=join('练习记录',local+'-'+games+'局-'+process.pid)
  await mkdir('练习记录',{recursive:true})
  await mkdir(folder)
  const save=(name,body)=>writeFile(join(folder,name),body,{flag:'wx'})
  const missed=rows.filter(r=>r.winner!=='team').map(r=>r.seed)
  const labels=pair?['余烬','逆翎 · 长机','逆翎 · 僚机']:['折锋','隼影 · 长机','逐电 · 僚机']
  const lines=[
    pair?'苍穹竞技场　R1　双机极限　逆翎 / 星弦 / 岩鹰 × 2 / 雨燕 × 2 / 诱饵舱 × 2':'苍穹竞技场　R1　双机挑战折锋',
    '开局 '+seed+' 至 '+rows.at(-1).seed+'，每局最多 '+report.config.limit/60+' 秒',
    '',
    '通关 '+s.wins+' / '+s.games+' 局（'+s.teamWinPct+'%），全队生还获胜 '+s.teamIntact+' 局',
    '落败 '+s.losses+' 局，平局 '+s.draws+' 局，打到时限 '+s.atLimit+' 局，有误伤 '+s.friendlyFireGames+' 局',
    '战斗时长中位数 '+s.medianSeconds+' 秒，平均 '+s.averageSeconds+' 秒',
    '实际用时 '+t.elapsedSeconds+' 秒，每分钟 '+t.gamesPerMinute+' 局，含首局回放核验',
    '',
    ...s.planes.map(p=>labels[p.id]+'　生还 '+p.survived+' 局，场均对敌伤害 '+p.meanDamage+'，场均误伤 '+p.meanFriendly+'，平均剩余机况 '+p.meanLife),
    '',
    '未通关开局　'+(missed.join('、')||'无'),
    '将本目录的「首局.raid.json」导入同一版 R1 游戏，即可观看开局 '+seed+' 的录像。'
  ]
  const summary=lines.join('\r\n')
  const table=['开局\t结果\t战斗秒数\t生还数\t折锋机况\t长机机况\t僚机机况\t长机伤害\t僚机伤害\t线程用时毫秒',
    ...rows.map((r,i)=>[r.seed,r.reason,r.seconds,r.alive,...r.planes.map(p=>p.life),r.planes[1].damage,r.planes[2].damage,t.gameMs[i]].join('\t'))]
  await Promise.all([
    save('首局.raid.json',JSON.stringify(tape)+'\n'),
    save('逐局.json',JSON.stringify(report)+'\n'),
    ...options.pilots.map(p=>save(pair?p.id+'-'+p.name:p.name,p.source))
  ])
  await save('练习战报.txt','\uFEFF'+summary+'\r\n\r\n'+table.join('\r\n')+'\r\n')
  console.log('\n'+summary+'\n\n战报和程序快照已保存到 '+folder)
}
practice().catch(error=>{
  console.error('练习未完成，'+String(error.message).slice(0,400))
  process.exitCode=1
})
