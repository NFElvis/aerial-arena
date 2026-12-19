import {createHash,randomBytes} from 'node:crypto'
import {createReadStream,openSync,closeSync,writeSync,readFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {Zip,ZipDeflate} from 'fflate'

export async function hashFile(file){
  const h=createHash('sha256')
  for await(const chunk of createReadStream(file))h.update(chunk)
  return h.digest('hex')
}
// Feed only one replay at a time, even on a multi-GB bracket.
export async function archive(dir,paths,out){
  const temp=out+'.'+randomBytes(5).toString('hex')+'.part'
  const fd=openSync(temp,'wx',0o600)
  let done=false,error
  const sink=new Zip((err,chunk,final)=>{
    if(err){error=err;return}
    let pos=0
    while(pos<chunk.length)pos+=writeSync(fd,chunk,pos,chunk.length-pos)
    done=final
  })
  try{
    for(const [i,path] of paths.entries()){
      if(i%12===0)await new Promise(r=>setImmediate(r))
      const file=new ZipDeflate(path,{level:5})
      file.mtime=new Date(2020,0,1)
      sink.add(file)
      file.push(readFileSync(join(dir,path)),true)
      if(error)throw error
    }
    sink.end()
    if(error||!done)throw error??Error('归档未完成')
  }finally{closeSync(fd)}
  renameSync(temp,out)
  return hashFile(out)
}
