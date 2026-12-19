/** Allowlist only the reviewed original assets in the public web build. */
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const root=new URL('../assets/public-site/',import.meta.url)
const labels=['pull-up','over-g','locked','incoming','altitude','angle','traffic','engine']
const langs=['zh','en']
const neutral='6510580397a7802bb964f3aad5220a2ee6cfe3e19bb6a0d1d5166ae47f730917'
export async function safePublicationAssets(){
  const sums=new Map((await readFile(new URL('SHA256SUMS',root),'utf8')).trim().split(/\r?\n/).map(line=>{
    const [sha,path]=line.split('  ')
    return [path.replace(/^\.\//,''),sha]
  }))
  async function approved(path){
    const bytes=await readFile(new URL(path,root))
    const hash=createHash('sha256').update(bytes).digest('hex')
    if(hash!==sums.get(path))throw Error('Publication asset checksum mismatch: '+path)
    return bytes
  }
  const voiceFor=async lang=>Object.fromEntries(await Promise.all(labels.map(async cue=>{
    const bytes=await approved('voices/'+lang+'/'+cue+'.mp3')
    if(bytes.length<512||bytes.length>24576)throw Error('Invalid approved voice size '+cue)
    return [cue,'data:audio/mpeg;base64,'+bytes.toString('base64')]
  })))
  const hangar=await approved('hangar-original-neutral.webp')
  if(createHash('sha256').update(hangar).digest('hex')!==neutral)throw Error('Only the reviewed original hangar replacement is allowed.')
  const cockpitVoice=Object.fromEntries(await Promise.all(langs.map(async lang=>[lang,await voiceFor(lang)])))
  return {cockpitVoice,airfield:'data:image/webp;base64,'+hangar.toString('base64')}
}
