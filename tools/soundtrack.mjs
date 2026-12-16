import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {soundtrack} from '../src/featuredMusic.ts'

// Only the four reviewed masters can enter the shared, single-file build.
// Independent data blocks keep large recordings out of the JS parser.
export async function soundtrackBlocks(){
  const folder='assets/bgm-masters/'
  const hashes=new Set((await readFile(folder+'SHA256SUMS','utf8')).trim().split(/\r?\n/))
  const blocks=await Promise.all(soundtrack.map(async({key,file})=>{
    const bytes=await readFile(folder+file)
    const hash=createHash('sha256').update(bytes).digest('hex')
    if(!hashes.has(hash+'  '+file))throw Error('配乐原档校验失败 '+file)
    return '<script type="application/octet-stream" id="score-'+key+'">'+bytes.toString('base64')+'</script>'
  }))
  return blocks.join('\n')
}
