import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {soundtrack,siteScore} from '../src/featuredMusic.ts'

// Only the reviewed masters can enter the shared, single-file build.
// Independent data blocks keep large recordings out of the JS parser.
export async function soundtrackBlocks({staticDirectory=null}={}){
  const folder='assets/bgm-masters/'
  const hashes=new Set((await readFile(folder+'SHA256SUMS','utf8')).trim().split(/\r?\n/))
  if(staticDirectory)await mkdir(staticDirectory,{recursive:true})
  const blocks=await Promise.all((staticDirectory?[...soundtrack,...siteScore]:soundtrack).map(async({key,file})=>{
    const bytes=await readFile(folder+file)
    const hash=createHash('sha256').update(bytes).digest('hex')
    if(!hashes.has(hash+'  '+file))throw Error('配乐原档校验失败 '+file)
    if(staticDirectory){
      if(!/^[a-zA-Z0-9_-]+[.](mp3|flac|wav)$/.test(file))throw Error('Invalid published master name')
      await writeFile(staticDirectory+'/'+file,bytes)
      return '<script type="application/octet-stream" id="score-'+key+'" data-src="./media/bgm/'+file+'"></script>'
    }
    return '<script type="application/octet-stream" id="score-'+key+'">'+bytes.toString('base64')+'</script>'
  }))
  return blocks.join('\n')
}
