// Optional local-only edition. The default build and source ZIP remain
// portable and never contain the machine-specific music folder.
import {open,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {catalog,loadSelection} from './local-selection.mjs'

const [html,tracks]=await Promise.all([readFile('dist/index.html','utf8'),loadSelection()])
if(!tracks.size)throw Error('未找到本机精选，保留普通离线版。')
const marker='<script>'
const at=html.lastIndexOf(marker)
if(at<0)throw Error('找不到游戏脚本')
const file=await open('dist/personal.html','w')
try{
  await file.writeFile(html.slice(0,at))
  const metadata=JSON.stringify(catalog(tracks)).replaceAll('<','\\u003c')
  await file.writeFile('<script type="application/json" id="flight-collection">'+metadata+'</script>\n')
  for(const [key,track] of tracks){
    const data=await readFile(track.file)
    if(createHash('sha256').update(data).digest('hex')!==track.sha256)throw Error('曲目已更改，请重新构建。')
    await file.writeFile('<script type="application/octet-stream" id="track-'+key+'">'+data.toString('base64')+'</script>\n')
  }
  await file.writeFile(html.slice(at))
}finally{await file.close()}
console.log('dist/personal.html · 本机专用 · '+tracks.size+' 首精选')
