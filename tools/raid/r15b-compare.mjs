// Two runs on the same clock. Use a common projection so changes of scale
// cannot masquerade as a flank. Check all four films against the handoff.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {buildEngine,loadEngine} from './train.mjs'
import {example15b,script} from './r15b-lab.mjs'
import {plot} from './r15b-film.mjs'
const engine=await loadEngine(await buildEngine()),out='dist/raid-compare-r15b'
await mkdir(out,{recursive:true})
const films=[]
for(const [label,signature,match] of [
 ['01-越岭长机-287006','568906616',['scout','straight',287006,'coast',1]],
 ['02-追射长机-287006','2099722429',['joint','straight',287006,'coast',1]],
 ['03-并列进场-287011','1289670198',['scout','straight',287011,'pillars',0,150,'cruise:cruise']],
 ['04-前后梯次-287011','-96120381',['scout','straight',287011,'pillars',0,150,'trail:cruise']]
]){
 const f=await example15b(engine,...match)
 if(f.tape.signature!==signature)throw Error(label+' 复算不符')
 await writeFile(out+'/'+label+'.raid.json',JSON.stringify(f.tape))
 films.push(f)
}
for(const [name,id] of [['蓝队-独飞','straight'],['红队-越岭','ridgeM'],['红队-追射','attack'],['错时规避','bait'],['同时规避','peel']])
 await writeFile(out+'/'+name+'.js',await script(id))
const plates=films.map((film,i)=>{
 const {frames}=film
 const p=plot({...film,frames:frames.concat(films[i^1].frames)},'双机对照')
 return {...p,frames,end:frames.at(-1)[0]}
})
const panel=(await readFile('tools/raid/r15b-film.html','utf8')).replace('</style>',
 'html,body,main{background:none;margin:0;padding:0;width:100%;overflow:hidden}header,.bar,.plate,.note,aside{display:none}.grid{display:block}.map{border:0;border-radius:0}#field{max-height:none;width:100%}</style>')
const page=(await readFile('tools/raid/r15b-compare.html','utf8'))
 .replace('/*DATA*/[]',()=>JSON.stringify(plates))
 .replace('/*PANEL*/null',()=>JSON.stringify(panel).replaceAll('<','\\u003c'))
await writeFile(out+'/同步对照.html',page)
console.log(out,plates.map(p=>p.end))
