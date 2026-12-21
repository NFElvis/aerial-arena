// Each cell changes exactly one program. Keep the map, lane, draw, side
// and opposing version fixed. A stage total is never used as a baseline.
const cell=()=>({games:0,better:0,worse:0,delta:0,from:0,to:0})
const pct=a=>a.games?100*a.delta/(3*a.games):0
export function groups(rows){
  const all=new Map()
  for(const r of rows){
    const {pair,version,swap,map,lane,draw}=r
    const k=[pair,map,lane,draw,swap].join('/')
    let b=all.get(k)
    if(!b)all.set(k,b={})
    if(!/^[A-P]{2}$/.test(pair)||pair[0]>=pair[1]||!['11','12','21','22'].includes(version)||
      ![0,1].includes(swap)||r.blue!==pair[swap]+version[swap]||
      r.red!==pair[1-swap]+version[1-swap]||b[version])throw Error('对照场次重复或座位、版本不一致')
    b[version]=r
  }
  for(const b of all.values())if(Object.keys(b).length!==4)throw Error('同一开局的四种版本组合不完整')
  return all
}
export function paired(b,id,against){
  if(!b?.['11']||!['1','2'].includes(against))throw Error('无效的对照组')
  const i=b['11'].pair.indexOf(id)
  if(i<0||id.length!==1)throw Error('对照席位不在本组')
  return ['1','2'].map(v=>b[i===0?v+against:against+v])
}
export function changes(rows,seats){
  const by=Object.fromEntries(seats.map(id=>[id,{first:cell(),final:cell(),byEnemy:{}}]))
  for(const b of groups(rows).values()){
    const {pair,arena}=b['11']
    for(const id of pair){
      const record=by[id],enemy=pair.replace(id,'')
      const vs=record.byEnemy[enemy]??={first:cell(),final:cell()}
      for(const [k,v] of [['first','1'],['final','2']]){
        const [old,next]=paired(b,id,v)
        const side=Number(old.red[0]===id)
        const from=old.points[side],to=next.points[side],delta=to-from
        for(const a of [record[k],vs[k]]){
          a.games++;a.from+=from;a.to+=to;a.delta+=delta
          a.better+=Number(delta>0);a.worse+=Number(delta<0)
          if(old.tick&&next.tick&&delta&&Math.abs(delta)>Math.abs(a.clip?.delta??0))
            a.clip={old:old.no,next:next.no,delta,arena,against:enemy,opponentVersion:v,side,from,to,
              before:old.reason,after:next.reason}
        }
      }
    }
  }
  for(const r of Object.values(by))for(const a of [r,...Object.values(r.byEnemy)]){
    a.first.pp=pct(a.first);a.final.pp=pct(a.final)
    a.average=(a.first.pp+a.final.pp)/2
    // A positive gap favours changing against the old opposition. It does
    // not establish intent, statistical significance, or a causal tactic.
    a.gap=a.first.pp-a.final.pp
  }
  return by
}
export function breakdown(rows){
  const by={}
  const line=()=>({games:0,wins:0,kill:0,out:0,forfeit:0,timed:0,draws:0,losses:0})
  for(const r of rows)for(const id of [r.blue,r.red]){
    const s=by[id]??=line()
    s.games++
    if(r.winner!==id){
      if(r.winner===null&&r.verdict!=='doubleFault')s.draws++
      else s.losses++
      continue
    }
    s.wins++
    if(r.verdict==='forfeit')s.forfeit++
    else if(r.verdict==='elimination')s[r.reason==='战机被击毁'?'kill':'out']++
    else s.timed++
  }
  return by
}
export function combined(a,b){
  if(!a||!b)return
  return Object.fromEntries(Object.keys(a).map(k=>[k,a[k]+b[k]]))
}
export const signed=n=>(n>0?'+':'')+n.toFixed(2)
export const rate=(n,games)=>(100*n/games).toFixed(2)+'%'
