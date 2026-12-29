import {students,titles} from './episode-arena.mjs'
export const labels={study:'战术室',mid:'原装期中',duel:'猜师父',exam:'七人毕业赛',masters:'挑战两位师父',practice:'课堂试飞',revisit:'重飞 1708'}
export const heads=['Base',...students]
export const source=d=>d.live?'AI 模型课堂 · 比分由游戏裁判计算':'本地脚本排练 · 对话、选择和改稿由脚本预设，比分由游戏裁判计算。未调用模型。'
export const names=keys=>keys.map(k=>titles[k]).join('、')||'无人'
export const sec=t=>(t/60).toFixed(3)
export const first=n=>n?'#'+n:'—'
export const sign=n=>n>0?'+'+n:String(n)
export const speaker=e=>['teacher','教练'].includes(e.role)?e.lane:e.role==='裁判'?'裁判':titles[e.lane]+'豆包'
