import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {parseArgs} from 'node:util'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fleet,jetIds} from '../../src/fleet.ts'
import {installTrial,trialSets} from './trials.mjs'
import {race} from './island.mjs'
import {iconPaths} from '../../src/planform.ts'
import {scan,clean} from './measure.mjs'
import {profile} from './profile.mjs'

const {values:{out,portraits,fleet:set}}=parseArgs({options:{
  fleet:{type:'string',default:'C1'},out:{type:'string',default:'.cache/envelope'},portraits:{type:'string'}
}})
if(!trialSets.includes(set))throw Error('Unknown fleet '+set)
installTrial(set)
const root=new URL('../../',import.meta.url)
const load=file=>readFile(new URL(file,root),'utf8')
const files=['aero','airdata','core','airflow','rigidBody','fleet','controls','gamepad','catalog','damage','steering']
const [pkg,html,style,js,art,...inputs]=await Promise.all([
  load('package.json'),load('tools/envelope/page.html'),load('tools/envelope/page.css'),
  load('tools/envelope/page.js'),portraits?readFile(portraits,'utf8'):'{}',
  ...files.map(id=>load('src/'+id+'.ts')),load('tools/envelope/measure.mjs'),load('tools/envelope/trials.mjs'),
  load('tools/envelope/island.mjs'),load('tools/envelope/profile.mjs')
])
const fingerprint=createHash('sha256').update(set).update(inputs.map(x=>x.replaceAll('\r','')).join('\n')).digest('hex')
let rev='local'
try{rev=execFileSync('git',['rev-parse','--short=8','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}catch{}
const pictures=JSON.parse(art)
for(const value of Object.values(pictures))if(!/^data:image\/(webp|png);base64,[a-zA-Z0-9+/]+=*$/.test(value))throw Error('Invalid portrait')
const jets=jetIds.map(id=>{
  const {code,name,role,design,note}=fleet[id]
  return {id,code,name,role,design,note,icon:iconPaths(id)}
})
const rows=[1000,2250,3000].flatMap(h=>jetIds.map(jet=>scan(jet,h)))
const laps=jetIds.flatMap(jet=>['reference','full','shift'].map(mode=>({jet,mode,splits:race(jet,mode)})))
const data={schema:1,version:JSON.parse(pkg).version,rev,fingerprint,set,jets,rows,laps}
const json=JSON.stringify(data,(k,v)=>{
  if(typeof v==='number'&&!Number.isFinite(v))throw Error('Non-finite '+k)
  return v
})
const inline=x=>x.replaceAll('<','\\u003c')
const page=html.replace('/* STYLE */',()=>style)
  .replace('/* MEASUREMENTS */',()=>inline(json))
  .replace('/* PORTRAITS */',()=>inline(JSON.stringify(pictures)))
  .replace('/* SCRIPT */',()=>js)
function csv(header,records){
  return '\uFEFF'+[header,...records.map(r=>r.join(','))].join('\r\n')+'\r\n'
}
const curves=csv('jet,height_m,kmh,instant_deg_s,sustained_deg_s,straight_ps_m_s,straight_accel_m_s2,instant_ps_m_s',
  rows.flatMap(r=>r.points.map(p=>[r.jet,r.height,p.v,p.instant,p.sustain,p.ps,p.accel,p.turnPs])))
const handling=csv('jet,height_m,kmh,mouse90_s,exit_kmh,delta_height_m,manual_roll90_s,full_gain3_kmh,boost_gain3_kmh,full_delta_height_m,boost_delta_height_m,reverse45_ticks,pull2_stall_ticks,mouse_reverse45_ticks,mouse180_s,exit180_kmh,delta_height180_m',
  rows.flatMap(r=>r.handling.map(p=>[r.jet,r.height,p.v,p.mouse.seconds,p.mouse.exit,p.mouse.heightChange,p.roll,p.full.gain,p.boost.gain,p.full.heightChange,p.boost.heightChange,p.reverseTicks,p.stallTicks,p.mouseReverse,p.double.seconds,p.double.exit,p.double.heightChange])))
const circuit=csv('jet,mode,gate,elapsed_s',laps.flatMap(l=>l.splits.map((time,i)=>[l.jet,l.mode,i+1,time])))
const checks=csv('jet,height_m,test,kmh,predicted_deg_s,observed_deg_s,delta_deg_s,max_dheight_m,max_dspeed_kmh,stall_ticks,pass',
  rows.flatMap(r=>[...r.tries,...r.checks].map((p,i)=>[r.jet,r.height,i<r.tries.length?'peak':'fixed',p.v,p.expected,p.measured,p.delta,p.altDrift,p.speedDrift,p.stallTicks,clean(p)])))
const summary=csv('jet,height_m,stall_ref_kmh,level_top_kmh,top_dspeed_kmh,top_dheight_m,instant_peak_kmh,instant_deg_s,sustained_peak_kmh,sustained_deg_s,verified_kmh,verified_deg_s',
  rows.map(r=>[r.jet,r.height,r.stall,r.top,r.straightTest.speedDrift,r.straightTest.altDrift,r.corner,r.points.find(p=>p.v===r.corner).instant,r.best,r.points.find(p=>p.v===r.best).sustain,r.verified?.v,r.verified?.measured]))
await mkdir(out,{recursive:true})
await Promise.all(Object.entries({'index.html':page,'envelope.json':json+'\n','curves.csv':curves,
  'handling.csv':handling,'circuit.csv':circuit,'checks.csv':checks,'summary.csv':summary,
  'profile.json':JSON.stringify(profile(data),null,2)+'\n'}).map(([file,text])=>writeFile(join(out,file),text)))
const fixed=rows.flatMap(r=>r.checks),peak=rows.flatMap(r=>r.tries)
console.log('Flight model',fingerprint,' • ',rows.length,'sweeps,',rows.reduce((n,r)=>n+r.points.length,0),'points')
console.log('Fixed-speed checks',fixed.filter(clean).length,'/',fixed.length,'max error',Math.max(...fixed.map(c=>Math.abs(c.delta))))
console.log('Peak checks',peak.filter(clean).length,'/',peak.length,' • ',out)
