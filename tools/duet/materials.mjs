// The old invitation kit is signed. Adapt a copy for the two-seat desks.
// Strip hangar recommendations without changing game data or simulation.
import {fleet} from '../../src/fleet.ts'
import {arenas,guns,missiles} from '../../src/catalog.ts'
import {rows} from '../../src/payload.ts'
import {need} from './files.mjs'

const encode=value=>JSON.stringify(value,null,2)+'\n'
export const notes=new Set([fleet,arenas,guns,missiles,rows].flatMap(table=>
  Object.values(table).map(v=>v.note)).filter(Boolean))

function physics(bytes){
  // Only replace exact catalogue string values in esbuild's output. Refuse
  // to ship a partial match after a new build or a change of encoding.
  const left=new Set(notes)
  const text=bytes.toString('utf8').replace(/\bnote:("(?:\\.|[^"\\])*")/g,(field,literal)=>{
    const value=JSON.parse(literal)
    if(!notes.has(value))return field
    left.delete(value)
    return 'note:""'
  })
  need(!left.size,'试飞工具中机库说明的格式有变化，请重新核对选手材料')
  return Buffer.from(text)
}

export function flightMaterials(files,controls){
  const aircraft=JSON.parse(files['data/aircraft.json'])
  const weapons=JSON.parse(files['data/weapons.json'])
  for(const entry of Object.values(aircraft))delete entry.note
  for(const entry of Object.values(weapons.main))delete entry.description
  for(const entry of weapons.board)delete entry.note
  files['data/aircraft.json']=encode(aircraft)
  files['data/weapons.json']=encode(weapons)
  files['physics.cjs']=physics(files['physics.cjs'])
  files['CONTROLS.md']=controls

  const flight=files['FLIGHT.md']
  const start=flight.indexOf('## 操作对象允许的键')
  need(start>0,'飞行说明的章节有变化，无法生成自测版手册')
  const shared=flight.slice(0,start)
    .replace('先使用 verify.cjs 核对整个发布包','仅使用本席已发放或生成的完整录像')
    .replace('请按本机位置和方向判断来路，失去目视后沿最后已知信息搜索。','')
    .replace('诱饵暂时把追踪引向旧航迹，保持直飞仍可能被击中，提前改变航线会影响结果。','诱饵暂时把追踪引向旧航迹，不保证脱锁。')
    .replace('仍要参考 `obstacleAhead`、`clearance` 和自己的爬升能力。','')
  files['FLIGHT.md']=shared.replace('## 精确试验与局部估算',
    '先看 [CONTROLS.md](CONTROLS.md) 核对操作返回值、倾斜姿态、输入保持方式与驾驶自测。这里列出工具、整备和观测。\n\n## 精确试验与局部估算')+
    '## 操作对象允许的键\n\n完整表、单位及冲突规则见 [CONTROLS.md](CONTROLS.md)。'+
    'target 与 pointer 使用以地平线为基准的角度差，不随滚转旋转。flaps 是本次决策的持续请求。'+
    'terrainAhead 位于 view 顶层。用 selftest 查看本稿实际输出和运动。\n'
  files['RULES.md']=files['RULES.md'].replace('控制和信息见 FLIGHT.md。','控制和观测见 CONTROLS.md、FLIGHT.md。驾驶自测独立于交卷判定。')
}
