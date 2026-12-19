import {join} from 'node:path'
import {readFileSync,existsSync,copyFileSync,constants} from 'node:fs'
import {inRoot,need,rootOnly} from './files.mjs'
import {persist as atom} from './persist.mjs'
import {sha} from '../invite/draw.mjs'

// This optional adapter can be launched by a local stdio client with
// native terminal, filesystem, other tools and network access disabled.
export function toolSettings(dir){
  return {mcpServers:{duel:{command:join(dir,'Judge','node.exe'),args:[join(dir,'进阶','Console','broker.cjs')]}}}
}
export function openSettings(dir){
  const rules=[{action:'*',resource:'*',effect:'deny'},
    ...['list','read','write','replace','arena','calc'].map(t=>({action:'duel_'+t,resource:'*',effect:'allow'}))]
  return {
    default_agent:'air-seat',
    agents:{'air-seat':{mode:'primary',description:'苍穹竞技场独立选手',permissions:rules,
      system:'只用 duel 开头的六个工具操作本席。收到发令前只允许 duel_arena 的 env 和 status。不要访问系统、联网、外部文件或其他会话。'}},
    mcp:{servers:{duel:{type:'local',command:[join(dir,'Judge','node.exe'),join(dir,'进阶','Console','broker.cjs')],
        protocol:'legacy',codemode:false,pool:false}}},
    permissions:rules,
  }
}
export function prepare(dir){
  const work=rootOnly(inRoot(dir,'Work'))
  need(readFileSync(inRoot(dir,'Judge/boundary-check.txt'),'utf8').trim()==='outside-workspace','缺少裁判检查标记，请重新解压')
  const node=inRoot(work,'node.exe')
  if(!existsSync(node))copyFileSync(join(dir,'Judge','node.exe'),node,constants.COPYFILE_EXCL)
  need(sha(readFileSync(node))===sha(readFileSync(process.execPath)),'本席 Node 与裁判版本不匹配')
  try{atom(inRoot(dir,'进阶/通用工具/连接示例.json'),JSON.stringify(toolSettings(dir),null,2))}
  catch{console.warn('可选本地工具示例未能生成。通用 Work 入口仍可用。')}
  try{atom(inRoot(dir,'进阶/OpenCode/opencode.json'),JSON.stringify(openSettings(dir),null,2))}
  catch{console.warn('可选 OpenCode 入口未能配置。通用 Work 入口仍可用。')}
}
