// Build a private index of the exact local files in a UTF-8 extended
// playlist. No copying, transcoding, directory crawling or network fetch.
import {readFile,realpath,mkdir,writeFile,rename} from 'node:fs/promises'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {inspectRecording} from './local-selection.mjs'

const dir=fileURLToPath(new URL('../music/',import.meta.url))

// Optional notes use numbered Markdown table rows.
function annotations(text){
  const labels=new Map()
  for(const line of text.split(/\r?\n/)){
    if(!/^\|\s*\d+\s*\|/.test(line))continue
    const [,n,title,album]=line.split('|').map(x=>x.trim())
    if(title&&album)labels.set(Number(n),{title,album})
  }
  return labels
}

export async function indexPlaylist(file,notes='',titles={}){
  if(/^[\\/]{2}/.test(file)||!file.toLowerCase().endsWith('.m3u8'))throw Error('请选择本地 M3U8 文件')
  const list=await realpath(file),root=dirname(list)
  const text=await readFile(list,'utf8'),labels=annotations(notes),tracks=[]
  const keys=new Set()
  let info
  for(const row of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
    const path=row.trim()
    if(path.startsWith('#EXTINF:')){
      info=/^#EXTINF:([0-9.]+),(.+)$/.exec(path)
      continue
    }
    if(!path||path.startsWith('#'))continue
    const index=tracks.length+1
    if(index>32||!info||!(Number(info[1])>0&&Number(info[1])<=1200))
      throw Error('第 '+index+' 首缺少有效时长，或清单超过 32 首')
    const item=await inspectRecording(root,path)
    if(!item)throw Error('第 '+index+' 首不是歌单目录中的受支持音频')
    const key='s-'+item.sha256.slice(0,24)
    if(keys.has(key))throw Error('第 '+index+' 首与前面的文件重复')
    keys.add(key)
    const [artist,...song]=info[2].split(' - ')
    const title=song.join(' - ').trim()||artist.trim()
    const note=labels.get(index)
    // Local labels follow the recording if the playlist is reordered. Never
    // treat a performer as a source, or accept a media path from a label.
    const display=titles[key]?.title??title.replace(/\s*[（(][^()（）]*(?:主题曲|主旋律|main theme)[^()（）]*[）)]/gi,'').trim()
    const album=titles[key]?.album??(note?.title===title?note.album:'本机精选')
    if([display,album].some(x=>typeof x!=='string'||!x.trim()||x.length>=100))throw Error('第 '+index+' 首的标签无效')
    tracks.push({key,name:display,title:display,album,duration:Number(info[1]),path,sha256:item.sha256})
    info=undefined
  }
  if(!tracks.length)throw Error('歌单中没有可用录音')
  return {root,tracks}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [file,notes]=process.argv.slice(2)
  if(!file)throw Error('请指定本地 M3U8 文件，可选第二个参数为曲目说明 Markdown 文件')
  let titles={}
  try{titles=JSON.parse(await readFile(resolve(dir,'titles.json'),'utf8'))}
  catch(e){if(e.code!=='ENOENT')throw e}
  const list=await indexPlaylist(file,notes?await readFile(notes,'utf8'):'',titles)
  await mkdir(dir,{recursive:true})
  const temp=resolve(dir,'selection.'+process.pid+'.tmp')
  await writeFile(temp,JSON.stringify(list,null,2)+'\n',{flag:'wx'})
  await rename(temp,resolve(dir,'selection.json'))
  console.log('本机精选已登记 '+list.tracks.length+' 首，重启本机服务后生效。')
}
