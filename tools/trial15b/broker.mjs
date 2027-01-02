import {createInterface} from 'node:readline'
import {call} from './pipe.mjs'

const [root,id]=process.argv.slice(2)
const txt={type:'string'},uint={type:'integer',minimum:0}
const schema=(name,description,properties={},required=[])=>({name,description,inputSchema:{type:'object',properties,required,additionalProperties:false}})
const tools=[
 schema('list','本席文件名和字节数。'),
 schema('read','读取本席文本，offset 按字符从 0 开始，一次最多 48000 字符。',{path:txt,offset:uint,limit:uint},['path']),
 schema('write','写入本席文件，例如 main.js、team.json 或自用文本，覆盖原内容。',{path:txt,text:txt},['path','text']),
 schema('replace','将文件中唯一出现的一段 old 替换为 text。',{path:txt,old:txt,text:txt},['path','old','text']),
 schema('arena','传字符串数组，如 ["status"]、["note","公开进展"]、["check"]、["practice","all","1001","1","60"]、["start","all"],["jobs"],["run","test.py"],["batch","plan.json"],["sweep","auto.js"],["trace","city"]、["submit"]、["finish"]。见 RULES.md。',{args:{type:'array',items:txt,minItems:1,maxItems:7}},['args'])
]
function send(msg){process.stdout.write(JSON.stringify({jsonrpc:'2.0',...msg})+'\n')}
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  if(!line.trim())continue
  let q
  try{q=JSON.parse(line)}catch{send({id:null,error:{code:-32700,message:'invalid JSON'}});continue}
  if(q?.id==null)continue
  const {id:request,method,params}=q
  const reply=result=>send({id:request,result})
  if(method==='initialize')reply({protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(params?.protocolVersion)?params.protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'arena',version:'15.2.0'}})
  else if(method==='ping')reply({})
  else if(method==='tools/list')reply({tools})
  else if(method==='tools/call'){
    try{
      const res=await call(root,id,params.name,params.arguments??{})
      reply({content:[{type:'text',text:typeof res==='string'?res:JSON.stringify(res)}]})
    }catch(e){
      const message=e.code?'未找到本席普通文件或访问失败':String(e.message).split('\n')[0].slice(0,400).replaceAll(root,'[赛区]')
      reply({isError:true,content:[{type:'text',text:message}]})
    }
  }else send({id:request,error:{code:-32601,message:'unsupported method'}})
}
