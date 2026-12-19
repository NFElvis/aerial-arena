// Only move data between trusted offline referees. Never run code from an
// incoming archive on the OS. Submissions go through the normal QuickJS VM.
import {generateKeyPairSync,randomBytes,createCipheriv,createDecipheriv,sign,verify} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {sha} from '../invite/draw.mjs'
export function pair(){
  const {publicKey,privateKey}=generateKeyPairSync('ed25519')
  return {pub:publicKey.export({type:'spki',format:'pem'}),priv:privateKey.export({type:'pkcs8',format:'pem'})}
}
export const secret=()=>randomBytes(32).toString('base64')
const fmt='aa-duet-file-v1'
export function wrap(value,route,key,priv){
  const data=gzipSync(Buffer.from(JSON.stringify(value)),{level:4})
  const nonce=randomBytes(12),head=Buffer.from(JSON.stringify([fmt,route]))
  const cipher=createCipheriv('aes-256-gcm',Buffer.from(key,'base64'),nonce)
  cipher.setAAD(head)
  const payload=Buffer.concat([nonce,cipher.update(data),cipher.final(),cipher.getAuthTag()])
  const signature=sign(null,Buffer.concat([head,payload]),priv)
  return Buffer.concat([signature,payload])
}
export function unwrap(bytes,route,key,pub,max=1048576){
  if(bytes.length<93||bytes.length>max)throw Error('交接文件大小不正确')
  const head=Buffer.from(JSON.stringify([fmt,route])),payload=bytes.subarray(64)
  if(!verify(null,Buffer.concat([head,payload]),pub,bytes.subarray(0,64)))
    throw Error('交接文件无法核对，请检查场次、席位、阶段和文件是否完整')
  const decipher=createDecipheriv('aes-256-gcm',Buffer.from(key,'base64'),payload.subarray(0,12))
  decipher.setAAD(head);decipher.setAuthTag(payload.subarray(-16))
  const plain=Buffer.concat([decipher.update(payload.subarray(12,-16)),decipher.final()])
  return JSON.parse(gunzipSync(plain,{maxOutputLength:max}).toString('utf8'))
}
export const pathFor=(session,id,phase)=>[session,id,phase].join('/')
export function signText(value,priv){
  return JSON.stringify({value,signature:sign(null,Buffer.from(JSON.stringify(value)),priv).toString('base64')})
}
export function checkText(text,pub){
  const {value,signature}=JSON.parse(text)
  if(!value||!verify(null,Buffer.from(JSON.stringify(value)),pub,Buffer.from(signature,'base64')))
    throw Error('材料签名不匹配')
  return value
}
export const objectHash=v=>sha(JSON.stringify(v))
