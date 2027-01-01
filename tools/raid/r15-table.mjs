import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
export function table15(rows,byMap=false,h2h=false){
  const groups=new Map()
  for(const row of rows)for(const i of [0,1]){
    const id=[row.rules,row.n,row.group,byMap?row.map:'*',i?row.b:row.a,h2h?(i?row.a:row.b):'*'].join('/')
    if(!groups.has(id))groups.set(id,{id,n:0,win:0,draw:0,opening:0,damage:0,out:0,crash:0,seconds:0,angle:0,close:0,timeout:0,fired:{},dealt:{}})
    const a=groups.get(id),t=row.teams[i]
    a.n++
    const w=i?1-row.winner:row.winner
    a.win+=+(w===1)
    a.draw+=+(w===.5)
    a.opening+=+(row.first[0]===i)
    a.damage+=t.damage
    a.out+=t.lost
    a.crash+=t.crash
    a.seconds+=row.tick/60;a.timeout+=+(row.tick===row.limit)
    a.angle+=t.open;a.close+=t.close
    for(const k of ['fired','dealt'])for(const [key,value] of Object.entries(t[k]))a[k][key]=(a[k][key]||0)+value
  }
  return [...groups.values()].map(a=>({...a,rate:(a.win+a.draw*.5)*100/a.n,dpm:a.damage*60/a.seconds}))
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [file,flag]=process.argv.slice(2),rows=JSON.parse(await readFile(file,'utf8'))
  console.log('rules/n/group/map/A/B   N    pts%    first%    dmg/round   loss   crash   sec    nose%    timeout')
  for(const t of table15(rows,flag==='map',flag==='pair').sort((a,b)=>a.id.localeCompare(b.id))){
    const per=v=>(v/t.n).toFixed(2)
    console.log(t.id,t.n,t.rate.toFixed(1),per(t.opening*100),per(t.damage),t.out,t.crash,per(t.seconds),(100*t.angle/Math.max(1,t.close)).toFixed(1),t.timeout)
  }
}
