// This client sends only the chosen entries to the local match official.
const {readFileSync}=require('node:fs')
const {request}=require('node:http')
const help='node arena.cjs entrant.pilot.js [--vs=gull|wick|post|track|weave|自己的旧版.pilot.js] [--map=coast|all] [--pairs=1] [--seed=1] [--trace=1]'
function load(file){
 if(!/^[^/\\:]+\.pilot\.js$/i.test(file))throw Error('请使用选手包目录内的 *.pilot.js 文件名')
 const buf=readFileSync(file)
 if(buf.length>131072)throw Error('程序文件过大')
 return buf.toString('utf8')
}
function run(){
 const [file,...args]=process.argv.slice(2)
 if(!file||file==='--help'){console.log(help);return}
 const opts={vs:'gull',map:'coast',pairs:'1',seed:'1',trace:'0'}
 for(const flag of args){
   const m=/^--(vs|map|pairs|seed|trace)=(.+)$/.exec(flag)
   if(!m)throw Error(help)
   opts[m[1]]=m[2]
 }
 if(!['0','1'].includes(opts.trace))throw Error(help)
 const info=file==='--fields'||file==='--check'
 const self=opts.vs.endsWith('.pilot.js')
 const body=info?undefined:JSON.stringify({file:load(file),other:self?load(opts.vs):undefined,
   vs:self?'self':opts.vs,map:opts.map,pairs:+opts.pairs,seed:+opts.seed,trace:opts.trace==='1'})
 const req=request({host:'127.0.0.1',port:4186,path:info?'/info':'/practice',method:info?'GET':'POST',
   headers:{'x-arena':'arena-1v1-r5','content-type':'application/json'}},res=>{
    let text='';res.setEncoding('utf8')
    res.on('data',s=>text+=s)
    res.on('end',()=>{
      try{
        const result=JSON.parse(text)
        if(res.statusCode!==200)throw Error(result.error||'陪练暂不可用')
        if(file==='--fields')console.log(result.selfFields.join(' '))
        else if(info)console.log(result.edition,result.rulesId,result.coaches.join(' '))
        else{console.log(text);if(result.stats.penalties)process.exitCode=2}
      }catch(e){console.error(e.message);process.exitCode=1}
    })
 })
 req.on('error',()=>{console.error('本机陪练没有连接。请告知组织者，勿自行搜索其他目录。');process.exitCode=1})
 req.end(body)
}
try{run()}catch(e){console.error(e.message);process.exitCode=1}
