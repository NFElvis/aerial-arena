// Editorial links only: do not fetch, prefetch, embed, or play these tracks.
const recommendations=[
  ['《战争雷霆》',[
    ['Advance Australia','https://www.youtube.com/watch?v=46oYJSQlko8'],
    ["Bandit at 6 O’clock",'https://www.youtube.com/watch?v=RyI9uV5KgeE'],
  ]],
  ['《皇牌空战》',[
    ['Daredevil','https://www.youtube.com/watch?v=_h6QFqGla7E'],
    ['ZERO','https://www.youtube.com/watch?v=YjmU93_oE7E'],
    ['The Liberation of Gracemeria','https://www.youtube.com/watch?v=Af53mDmRx5o'],
  ]],
] as const

export function mountScoreGuide(){
  const host=document.getElementById('scoreGuide')
  if(!host)return
  const details=document.createElement('details'),summary=document.createElement('summary')
  summary.textContent='两款空战原声推荐 · 外部试听'
  details.append(summary)
  for(const [game,tracks] of recommendations){
    const row=document.createElement('p'),title=document.createElement('strong')
    title.textContent=game
    row.append(title)
    tracks.forEach(([name,url],i)=>{
      const link=document.createElement('a')
      link.textContent=name
      link.href=url;link.target='_blank';link.rel='noopener noreferrer'
      if(i)row.append(' · ')
      row.append(link)
    })
    details.append(row)
  }
  const note=document.createElement('p')
  note.textContent='链接在新标签页打开。导入已有的本地音频文件后，才能在上方曲库中选播。'
  details.append(note)
  host.replaceChildren(details)
}
