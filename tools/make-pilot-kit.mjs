import {mkdir,copyFile} from 'node:fs/promises'
import {join} from 'node:path'
import {edition} from '../src/contestRules.ts'
const dir=process.argv[2]??'versions/'+edition+'/pilot-kit'
await mkdir(dir,{recursive:true})
await Promise.all(['README.md','PROMPT.txt','arena.cjs'].map(file=>
  copyFile(new URL('./pilot-kit/'+file,import.meta.url),join(dir,file))))
console.log('选手包 '+edition+' · '+dir)
