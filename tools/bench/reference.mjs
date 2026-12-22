import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync,symlinkSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {unzipSync} from 'fflate'
import {roster} from '../../src/challengers.ts'
import {builtinPilot} from '../builtin-pilot.mjs'

export const root=join(import.meta.dirname,'../..')

export const base='f361c50e62013dc46029f85145f153b8ed271bb7'

// The second eight use different public identities but identical programs.
// In the file cup, mirrored starts must therefore give each twin equal totals.
export function leaguePilots(seats){
  const entries=roster.map(builtinPilot)
  const copies=seats===8?[]:entries.map(text=>text.replace('id: arena.','id: trial.').replace('callsign: ','callsign: 复赛'))
  assert.equal(entries.length+copies.length,seats)
  return {entries,copies}
}

// Extract only the trusted reference commit into a fresh temporary tree.
export function referenceTree(dir){
  const tree=join(dir,'original')
  const bytes=execFileSync('git',['archive','--format=zip',base,'index.html','package.json','package-lock.json','examples','src','tools'],
    {cwd:root,maxBuffer:32*1024*1024})
  for(const [file,body]of Object.entries(unzipSync(bytes))){
    if(file.endsWith('/'))continue
    const dest=join(tree,file)
    mkdirSync(dirname(dest),{recursive:true})
    writeFileSync(dest,body)
  }
  symlinkSync(join(root,'node_modules'),join(tree,'node_modules'),'junction')
  return tree
}
export const reference=(tree,file)=>import(pathToFileURL(join(tree,'tools/duet',file)))
