// 导播算法示例。每局重新创建一次。这个文件会由本机 Node.js 直接执行。
// 输入只含当前及已发生的事。只使用函数参数，不读文件、系统时间或网络。
export function createDirector() {
  let lastMissile = -20
  const shown = new Map()
  const distance = (p,q) => Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)
  return function direct(frame) {
    const {planes,missiles,history,time,shot} = frame
    const live = planes.filter(p => p.life > 0)
    if (!live.length) return {focus:0,mode:'wide'}
    const current = shot && planes[shot.focus]
    if (current) shown.set(current.id,time)
    const keep = () => ({focus:shot.focus,mode:shot.mode})
    const close = planes[0].life > 0 && live.some(p => p.id && distance(p,planes[0]) < 1400)

    // 开场给出空间关系，避免上来就盯着一个机尾。
    if (time < 3 && !close) return {focus:live[0].id,mode:'wide'}
    if (current?.life > 0) {
      if (shot.mode === 'missile') {
        if (shot.age < 2.3 && missiles.some(m => m.owner === shot.focus || m.target === shot.focus)) return keep()
      } else if (shot.age < 1.9) return keep()
    }

    // 跟随仍有足够飞行距离的导弹。只取该发射者的第一枚在空弹。
    if (time - lastMissile >= 8 && shot?.mode !== 'missile') {
      for (const m of missiles) {
        const target = planes[m.target]
        if (!target?.life || !planes[m.owner]?.life || distance(m,target) < 1280) continue
        if (missiles.find(q => q.owner === m.owner) !== m) continue
        lastMissile = time
        return {focus:m.owner,mode:'missile'}
      }
    }

    // 以近期事件、开火与距离做选择。轻微偏好原机位，避免两架机互抢镜头。
    const recent = history.filter(e => time-e.time < 1.4)
    const score = p => {
      const target = planes[p.target]
      const d = target?.life ? distance(p,target) : 10000
      const unseen = Math.min(1,(time-(shown.get(p.id)??-10))/8)
      let value = unseen + (p.firing ? 1.5 : 0) + 1.2/(1+d/1000)
      if (shot?.focus === p.id && shot.age < 4.5) value += 1
      for (const e of recent) {
        if (e.actor === p.id && e.type === 'maneuver') value += 3
        if (e.actor === p.id && e.type === 'kill') value += 4
        if (e.target === p.id && e.type === 'launch') value += 1
      }
      return value
    }
    const focus = live.sort((a,b) => score(b)-score(a) || a.id-b.id)[0].id
    if (focus === shot?.focus && shot.mode !== 'missile' && shot.age < 4.5) return keep()
    const mode = close && planes[focus].firing ? 'chase' : 'track'
    return {focus,mode}
  }
}
