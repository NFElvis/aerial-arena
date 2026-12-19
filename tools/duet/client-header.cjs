// Local files only. This client never opens a socket. The controller
// monitors its own fixed mailbox while the operator window is open.
const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {gunzipSync}=require('node:zlib')
const {unzipSync}=require('fflate')
const {exact,inRoot,newID,textFile}=require('./files.mjs')
const {persist:atom}=require('./persist.mjs')
const {setTimeout:sleep}=require('node:timers/promises')
const root=path.basename(__dirname)==='Console'?path.resolve(__dirname,'../..','Work'):__dirname
const show=value=>console.log(JSON.stringify(value,null,2))
const required=(a,msg)=>{if(!a)throw Error(msg)}
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const inside=file=>inRoot(root,file)
const read=file=>textFile(root,file,24000000)
const json=file=>JSON.parse(read(file))
const pilot=file=>textFile(root,file,131072)
function write(name,data,create=false){
  const dest=inside(name)
  if(create&&fs.existsSync(dest))return
  atom(dest,data)
}
async function net(op,args={}){
  const seat=json('seat.json'),key=newID()
  const job=inside('relay/'+key+'.req'),out=inside('relay/'+key+'.ack')
  const posted=Date.now()
  const payload=JSON.stringify({id:seat.id,session:seat.session,op,args})
  required(Buffer.byteLength(payload)<580000,'请求过大')
  atom(job,payload)
  try{
    while(!fs.existsSync(out)){
      if(Date.now()-posted>1200000)throw Error('裁判繁忙，请稍后查看 status')
      if(Date.now()-posted>5000){
        const stamp=inside('relay/live')
        if(!fs.existsSync(stamp)||Date.now()-fs.statSync(stamp).mtimeMs>5000)throw Error('未连接裁判。请让主办人运行本席的 开始比赛.cmd，并保留窗口。')
      }
      await sleep(60)
    }
    const result=JSON.parse(gunzipSync(exact(out,128*1024*1024),{maxOutputLength:384*1024*1024}).toString('utf8'))
    required(result.ok,result.message||'未完成')
    if(result.packet){
      const bytes=Buffer.from(result.packet,'base64')
      required(sha(bytes)===result.hash,'本轮材料不完整，请重领')
      return {bytes,hash:result.hash,phase:result.phase,prior:result.prior}
    }
    required(result.status?.id===seat.id&&result.status.session===seat.session&&result.status.kitHash===seat.kitHash&&
      Object.keys(seat.commitments).every(k=>seat.commitments[k]===result.status.commitments[k]),'赛事信息与本席不符')
    return result
  }finally{
    for(const file of [job,out]){try{fs.unlinkSync(file)}catch{}}
  }
}
