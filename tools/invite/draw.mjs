import {createHash} from 'node:crypto'
export const sha=data=>createHash('sha256').update(data).digest('hex')
export function practiceDraw(map,seed=1,lane){
  if(!Number.isSafeInteger(seed)||seed<0||lane!==undefined&&(!Number.isInteger(lane)||lane<1||lane>4))
    throw Error('练习编号须为非负整数，航线是 1 至 4')
  const hex=sha('aa-invite/v1/practice/'+map+'/'+seed).slice(0,32)
  if(lane===undefined)return hex
  return ((parseInt(hex.slice(0,2),16)&249)|((lane-1)<<1)).toString(16).padStart(2,'0')+hex.slice(2)
}
