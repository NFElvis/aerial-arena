import {readFile} from 'node:fs/promises'
const root=new URL('../../assets/raid/',import.meta.url)
export const fxNames=['charge','rail','crack','salvo','fence','frost','cobra']
export const voiceKeys=['ashOpen','ashFirst','ashPack','ashCut','ashTail','ashHit','ashAlone','ashFinal','ashLine','ashMiss','ashAgain','ashLose','ashWin']
const mp3=async(dir,k)=>(await readFile(new URL(dir+'/'+k+'.mp3',root))).toString('base64')
export async function loadEmber8(){
  const voices={},fx={}
  for(const k of voiceKeys)voices[k]=await mp3('ember',k)
  for(const k of [...voiceKeys.map(name=>'vet'+name.slice(3)),'vetSnake','vetRead'])
    voices[k]=await mp3('ember8',k)
  for(const k of fxNames)fx[k]=await mp3('ember8',k)
  const music=await Promise.all(['approach','pursuit','duel'].map(k=>mp3('ember',k)))
  return {voices,fx,music}
}
