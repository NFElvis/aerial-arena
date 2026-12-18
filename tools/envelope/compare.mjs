// Small, self-contained counterpart to the three interactive lab pages.
import {readFile,writeFile} from 'node:fs/promises'
import {join,relative,sep} from 'node:path'
import {trialSets} from './trials.mjs'
import {jetIds,fleet} from '../../src/fleet.ts'

const dir=process.argv[2]??'.cache/fleet'
const sets=await Promise.all(trialSets.map(async id=>{
  const data=JSON.parse(await readFile(join(dir,id,'envelope.json'),'utf8'))
  if(data.set!==id)throw Error('Wrong dataset in '+id)
  return data
}))
const headings=['旧版','A','B','B1','C1'],colors=['#596e81','#007a78','#bf4918','#205fc8','#a33477']
const charts=[
  ['直线加速','666 km/h 起步 · 3 秒增速（km/h）',60,150,0,p=>p.full.gain],
  ['连续压弯','666 km/h 入弯 · 同向转过 180° 的速度变化（km/h）',-100,100,0,p=>p.double.exit-666],
  ['低速转向','450 km/h 入弯 · 同向转过 180° 的用时（秒）',5,7.5,2,(_,low)=>low.double.seconds],
  ['手动反打','666 km/h · 右倾 45° 到左倾 45°（帧）',20,75,0,p=>p.reverseTicks],
  ['鼠标反打','666 km/h · 右倾 45° 到左倾 45°（帧）',30,90,0,p=>p.mouseReverse],
  ['云岬群岛 · 13 环','持续按住 Shift · 首环到末环（秒）',55,70,2,(_,low,lap)=>lap]
]
const title='五机试飞 · 0.29 参数、A、B、B1 与当前 C1'
let svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1038" width="1200" height="1038">
<title>${title}</title>
<style>text{font-family:'Microsoft YaHei','Noto Sans CJK SC',sans-serif;font-variant-numeric:tabular-nums}</style>
<rect width="1200" height="1038" fill="#eef3f5"/>
<rect width="1200" height="86" fill="#122c42"/>`
function text(x,y,label,size=16,color='#193447',anchor='start',weight=500){
  svg+=`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" font-weight="${weight}">${label}</text>\n`
}
text(34,40,title,25,'white','start',700)
text(34,67,'拟真 · 1,000 m · 满油门无加力 · 每秒 60 帧　 /　环岛竞速使用赛道起点和独立油门',15,'#bed3df')
for(const [i,[name,sub,min,max,digits,metric]] of charts.entries()){
  svg+=`<g transform="translate(${20+i%2*588},${106+Math.floor(i/2)*311})">
<rect width="572" height="292" rx="12" fill="white"/>\n`
  text(22,33,name,21,'#193447','start',700)
  text(22,59,sub,15,'#496579')
  const x=value=>+(88+242*(value-min)/(max-min)).toFixed(2)
  for(const v of [min,max,...(min<0?[0]:[])]){
    svg+=`<path d="M${x(v)} 97v173" stroke="#c8d6de" stroke-dasharray="4 3"/>`
    text(x(v),88,v,14,'#5e7483','middle')
  }
  headings.forEach((s,k)=>text(367+49*k,88,s,15,colors[k],'end',700))
  jetIds.forEach((jet,j)=>{
    const y=114+j*36
    text(22,y+5,fleet[jet].name)
    svg+=`<path d="M88 ${y}h242" stroke="#dfebed"/>`
    sets.forEach(({rows,laps},k)=>{
      const r=rows.find(r=>r.jet===jet&&r.height===1000)
      const at=v=>r.handling.find(p=>p.v===v)
      const lap=laps.find(l=>l.jet===jet&&l.mode==='shift').splits.at(-1)
      const v=metric(at(666),at(450),lap)
      if(!(v>=min&&v<=max))throw Error('Update scale for '+name)
      svg+=`<circle cx="${x(v)}" cy="${y+6*(k-2)}" r="4" fill="${colors[k]}"/>`
      text(367+49*k,y+5,(min<0&&v>0?'+':'')+v.toFixed(digits),16,colors[k],'end',600)
    })
  })
  svg+='</g>\n'
}
await writeFile(join(dir,'compare.svg'),svg+'</svg>\n')

// A local launcher for the single-file build. Keep the comparison folded
// until after the player has tried the blind flights.
const game=relative(dir,'dist/index.html').split(sep).map(encodeURIComponent).join('/')
const links=trialSets.map((id,i)=>`<article>
  <h2>${['0.29 参数','方案 A','原案 B','原版 B1','当前 C1'][i]}</h2>
  ${id==='C1'?`<a href="${game}?silent=1&amp;blind=1">开始盲飞</a>`:''}
  <a href="${id}/index.html">包线与竞速</a>
</article>`).join('\n')
await writeFile(join(dir,'index.html'),`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>五机盲飞 · 苍穹竞技场</title>
<style>
body{margin:6vh auto;background:#edf3f6;color:#16344c;max-width:1040px;padding:0 4vw;font:16px/1.6 "Microsoft YaHei",sans-serif}
nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:16px}
article{padding:18px 22px;background:white;border-radius:10px}h2{font-size:21px;margin:0 0 12px}
a{display:block;color:#145371;text-align:center;padding:9px;border-radius:5px;text-decoration:none}
a:first-of-type{background:#163f5f;color:white}a:hover{background:#006d68;color:white}
summary{cursor:pointer;font-weight:bold;padding:20px 0}img{width:100%}
</style>
<h1>五机盲飞</h1><p>云岬群岛 · 静音 · 统一外形。试试连续压弯和反打，按 Esc 或点暂停猜机型。</p>
<nav>${links}</nav>
<details><summary>飞完再看 · 五组指标对照</summary><img src="compare.svg" alt="五机的加速、转弯、反打与 13 环用时"></details>
</html>\n`)
