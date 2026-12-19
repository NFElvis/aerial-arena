import {renameSync,unlinkSync} from 'node:fs'
import {atom} from './files.mjs'

// On Windows a freshly closed reader may briefly deny replacement. Keep
// the flushed temporary file and old journal intact until a rename wins.
// Never retry invalid paths or remove the destination to work around locks.
const gates=new Set(['EBUSY','EPERM','EACCES'])
const pauses=[8,16,32,64,100,160,240,360,500]
const word=new Int32Array(new SharedArrayBuffer(4))
const pause=ms=>Atomics.wait(word,0,0,ms)
export function persist(path,bytes,write=atom,replace=renameSync,sleep=pause){
  try{write(path,bytes);return}catch(first){
    const src=first.path
    if(!gates.has(first.code)||first.syscall!=='rename'||first.dest!==path||
       typeof src!=='string'||!src.startsWith(path+'.')||!/^\.[0-9a-f]{28}\.part$/.test(src.slice(path.length)))throw first
    let last=first
    for(const ms of pauses){
      sleep(ms)
      try{replace(src,path);return}catch(e){
        last=e
        if(!gates.has(e.code))break
      }
    }
    try{unlinkSync(src)}catch{}
    throw last
  }
}
