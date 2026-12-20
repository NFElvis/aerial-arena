/** Allowlist only the reviewed original assets in the public web build. */
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const root=new URL('../assets/public-site/',import.meta.url)
const labels=['pull-up','over-g','locked','incoming','altitude','angle','traffic','engine']
const langs=['zh','en']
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
  const cockpitVoice=Object.fromEntries(await Promise.all(langs.map(async lang=>[lang,await voiceFor(lang)])))
  return cockpitVoice
}

// Stable template slots make a missing or duplicated credit a build error.
const menu=`    <details id="scoreCredits"><summary>配乐署名</summary>
      <p>Scott Buckley 的 <a href="https://www.scottbuckley.com.au/library/horizons/" target="_blank" rel="noopener noreferrer">Horizons</a>、<a href="https://www.scottbuckley.com.au/library/terminus/" target="_blank" rel="noopener noreferrer">Terminus</a>、<a href="https://www.scottbuckley.com.au/library/simulacra/" target="_blank" rel="noopener noreferrer">Simulacra</a> 按 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> 提供。保留作者原档，播放时调节音量。</p>
      <p>以下作品来自 OpenGameArt（CC0）。pauliuw · <a href="https://opengameart.org/content/the-field-of-dreams" target="_blank" rel="noopener noreferrer">The Field Of Dreams</a>、Vehicle · <a href="https://opengameart.org/content/col-legno" target="_blank" rel="noopener noreferrer">Col Legno</a>、cynicmusic · <a href="https://opengameart.org/content/battle-theme-a" target="_blank" rel="noopener noreferrer">Battle Theme A</a>、nene · <a href="https://opengameart.org/content/fight-for-better-future-rockmetal" target="_blank" rel="noopener noreferrer">Fight for Better Future</a>。</p>
    </details>`
const warnings=`<p>内置中英文告警由项目用 <a href="https://huggingface.co/hexgrad/Kokoro-82M" target="_blank" rel="noopener noreferrer">Kokoro</a> 与 <a href="https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh" target="_blank" rel="noopener noreferrer">Kokoro 普通话</a> 制作。</p>`
export function siteShell(shell,publicSite){
  const slots={
    'SITE-DESCRIPTION':publicSite?'<meta name="description" content="苍穹竞技场 · 3D 空战、自由飞行、赛事中心与王牌挑战">':'',
    'SITE-SCORE':menu,
    'SITE-VOICES':publicSite?warnings:''
  }
  for(const [slot,value] of Object.entries(slots)){
    const target='<!--'+slot+'-->'
    if(shell.split(target).length!==2)throw Error('请核对网页模板位置 '+slot)
    shell=shell.replace(target,()=>value)
  }
  return publicSite?shell.replace(' · 03 号机库 · {{VERSION}}',' · {{VERSION}}'):shell
}
