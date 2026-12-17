import {guns} from './catalog.ts'
import {jetIds,jetName,type Airframe} from './fleet.ts'
import {describePack,parsePack,primaryIds,specials,glyph,type Special} from './payload.ts'

const fields=['id','callsign','author','jet','gun','pack','first','engine','rules'] as const
export type PilotMeta={
  id?:string,callsign:string,author:string,jet:Airframe,gun:typeof primaryIds[number],pack:string,first?:Special,engine:string,rules?:string
}
export type PilotFile={
  meta:PilotMeta|null,source:string,identity:string|null,sha256:string,warnings:string[],errors:string[]
}

const marker=/^\s*\/\*\s*@aerial-pilot\b/
const header=/^\s*\/\*[ \t]*@aerial-pilot[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*\*\/[ \t]*(?:\r?\n|$)/
type Fields=Partial<Record<typeof fields[number],string>>

function validate(values:Fields):PilotMeta{
  function field(key:typeof fields[number]){
    const value=values[key]
    if(typeof value!=='string'||!value||value!==value.trim()||/[\p{Cc}\u2028\u2029]/u.test(value)||
      value.includes('*/')||value.includes('/*'))throw Error('飞行员字段缺失或无效 '+key)
    return value
  }
  const callsign=field('callsign'),author=field('author'),engine=field('engine')
  const id=values.id===undefined?undefined:field('id')
  if(id&&!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(id))throw Error('无效选手标识 id')
  const jet=jetIds.find(k=>k===values.jet),gun=primaryIds.find(k=>k===values.gun)
  const pack=parsePack(values.pack)
  if(!jet)throw Error('未知机型 jet')
  if(!gun)throw Error('无效主武器 gun')
  if(!pack)throw Error('无效整备 pack')
  if(!/^\d+\.\d+\.\d+$/.test(engine))throw Error('无效版本 engine')
  const first=specials.find(m=>m===values.first)
  if(values.first!==undefined&&(!first||!pack.includes(glyph[first])))throw Error('首选挂载 first 必须在整备中')
  const rules=values.rules===undefined?undefined:field('rules')
  if(rules&&!/^[a-zA-Z0-9._-]{1,48}$/.test(rules))throw Error('无效规则标识 rules')
  return {...(id?{id}:{}),callsign,author,jet,gun,pack,...(first?{first}:{}),engine,...(rules?{rules}:{})}
}

function readHeader(body:string){
  const values:Fields={}
  for(const line of body.split(/\r?\n/)){
    if(/[\r\u2028\u2029]/.test(line))throw Error('飞行员字段中不能换行')
    if(!line.trim())continue
    const colon=line.indexOf(':')
    const key=fields.find(k=>k===line.slice(0,colon).trim())
    if(colon<1||!key)throw Error('未知飞行员字段或缺少冒号')
    if(Object.hasOwn(values,key))throw Error('重复的飞行员字段 '+key)
    values[key]=line.slice(colon+1).trim()
  }
  return validate(values)
}

function checkSize(text:string){
  if(text.length>32768)throw Error('含注释头最多 32768 个字符')
  return text
}

function encode(meta:PilotMeta|null,source:string){
  if(!source.trim())throw Error('缺少飞行程序')
  if(marker.test(source))throw Error('重复的飞行员注释头')
  if(!meta)return checkSize(source)
  const lines=fields.filter(k=>meta[k]!==undefined).map(k=>k+': '+meta[k])
  return checkSize(['/* @aerial-pilot',...lines,'*/',source].join('\n'))
}

export function format(meta:PilotMeta|null,source:string){
  return encode(meta&&validate(meta),source)
}

// Hash the unmodified UTF-8 text, including the header, BOM and line endings.
// Only the body goes to QuickJS, after the caller accepts the preview.
export async function parse(text:string):Promise<PilotFile>{
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  const sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
  try{
    const match=header.exec(checkSize(text))
    if((!match&&marker.test(text))||match?.[1].includes('*/'))
      throw Error('飞行员注释头格式错误，起止标记须独占一行')
    const meta=match?readHeader(match[1]):null
    const source=match?text.slice(match[0].length):text
    encode(meta,source) // Check the canonical length too, e.g. pack pads to eight slots.
    const warnings=[]
    if(!meta)warnings.push('无飞行员注释头，沿用对局配置，未指定选手身份')
    else if(!meta.id)warnings.push('未填写 id，按作者和呼号识别选手，改名会改变身份')
    const identity=!meta?null:meta.id?'id:'+meta.id:'name:'+JSON.stringify([meta.author.normalize(),meta.callsign.normalize()])
    return {meta,source,identity,sha256,warnings,errors:[]}
  }catch(error){
    return {meta:null,source:'',identity:null,sha256,warnings:[],errors:[(error as Error).message]}
  }
}

export function preview({meta,identity,sha256,warnings,errors}:PilotFile){
  return {identity,callsign:meta?.callsign,author:meta?.author,engine:meta?.engine,
    jet:meta&&jetName(meta.jet),gun:meta&&guns[meta.gun].name,pack:meta&&describePack(meta.pack),
    ...(meta?.first?{first:meta.first}:{}),...(meta?.rules?{rules:meta.rules}:{}),
    shortHash:sha256.slice(0,12),warnings,errors}
}
