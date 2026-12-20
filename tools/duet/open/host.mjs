import {createRequire} from 'node:module'
import {join,resolve} from 'node:path'
import {sha} from '../../invite/draw.mjs'
import {exact,need} from '../files.mjs'

// This is a first-party build created with the event in the organiser's
// private directory. No upload, pilot or individual return can select code.
export function loadRunner(dir,judge){
  const file=join(resolve(dir),'private','pilot-worker.cjs')
  need(sha(exact(file,24*1024*1024))===judge.toolHash,'06 推演程序与本场封存版本不符')
  return createRequire(import.meta.url)(file)
}
