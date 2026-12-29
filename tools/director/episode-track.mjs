// Director's tactical map. All vertices and health changes are taken from
// the verified game frames. No simulated camera or inferred end positions.
export function trace(frames){
  const track=[]
  for(let i=0;i<frames.length;i++){
    const {tick,p}=frames[i]
    if(tick%6&&i!==frames.length-1&&p.every((v,j)=>v.life===frames[i-1].p[j].life))continue
    track.push([tick,...p.flatMap(v=>[Math.round(v.x),Math.round(v.z),v.life,Math.round(v.y)])])
  }
  return track
}
export function flightBoard(tracks,labels,at=0,markers=[]){
  if(!tracks.every(t=>t?.length))return ''
  const end=Math.max(...tracks.map(x=>x.at(-1)[0]))
  return '<div class="scope"><div class="radars">'+tracks.map((t,i)=>
    '<div><b>'+labels[i]+'</b><canvas height="560" width="560" aria-label="战机俯视轨迹"></canvas><output></output></div>').join('')+
    '</div><div class="scrub"><button class="play">播放</button><input type="range" aria-label="对局时间" min="0" max="'+end+'" value="'+at+'"><b></b>'+
    '<select aria-label="回放速度"><option value="1">原速</option><option value="4" selected>4 倍</option><option value="10">10 倍</option></select></div>'+
    '<div class="marks">'+markers.map(([tick,label])=>'<button data-tick="'+tick+'">'+label+'</button>').join('')+
    '</div><small>俯视轨迹每 0.1 秒取样，另保留机况变化时刻。机况按蓝、红排列。已结束的场次停在终局。</small>'+
    '<script type="application/json">'+JSON.stringify(tracks).replaceAll('<','\\u003c')+'</script></div>'
}
export function installBoards(){
  for(const el of document.querySelectorAll('.scope')){
    const track=JSON.parse(el.querySelector('script').textContent)
    const range=el.querySelector('input'),toggle=el.querySelector('.play'),speed=el.querySelector('select')
    if(track.length>1)speed.value='1'
    const clock=el.querySelector('.scrub b')
    const side=560,center=side/2,limit=Number(range.max)
    let radius=1000
    for(const list of track)for(const f of list)for(const j of [1,2,5,6])radius=Math.max(radius,Math.abs(f[j]))
    const scale=248/radius
    const paint=(canvas,list,time)=>{
      const ctx=canvas.getContext('2d'),i=list.findLastIndex(r=>r[0]<=time),frame=list[i]
      ctx.fillStyle='#081622';ctx.fillRect(0,0,side,side)
      ctx.lineWidth=1.4;ctx.strokeStyle='#22374a'
      for(let y=center;y<side;y+=scale*1000)for(const j of [y,side-y]){
        ctx.beginPath();ctx.moveTo(0,j);ctx.lineTo(side,j);ctx.moveTo(j,0);ctx.lineTo(j,side);ctx.stroke()
      }
      for(const pos of [1,5]){
        const color=pos===1?'#65cbff':'#ff786d'
        const x=j=>center+list[j][pos]*scale,z=j=>center+list[j][pos+1]*scale
        ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineJoin='round'
        const path=(start,width,a)=>{
          ctx.lineWidth=width;ctx.globalAlpha=a;ctx.beginPath()
          for(let j=start;j<=i;j++)ctx.lineTo(x(j),z(j))
          ctx.stroke()
        }
        path(0,3,.43);path(Math.max(0,i-60),5,1)
        const p=Math.max(i-1,0),q=Math.min(i+1,list.length-1)
        ctx.save();ctx.translate(x(i),z(i));ctx.rotate(Math.atan2(z(q)-z(p),x(q)-x(p)))
        ctx.beginPath();ctx.moveTo(16,0);ctx.lineTo(-13,11);ctx.lineTo(-7,0);ctx.lineTo(-13,-11);ctx.closePath()
        ctx.strokeStyle='#061320';ctx.lineWidth=3;ctx.stroke();ctx.fill();ctx.restore()
      }
      const fixed=time>=list.at(-1)[0]
      canvas.nextElementSibling.textContent='蓝 '+frame[3]+'　红 '+frame[7]+'　'+(fixed?'定格 '+(frame[0]/60).toFixed(3)+' 秒':'')
    }
    const render=()=>{
      const t=Number(range.value)
      clock.textContent=(t/60).toFixed(3)+' 秒'
      el.querySelectorAll('canvas').forEach((c,i)=>paint(c,track[i],t))
    }
    let raf=0
    const pause=()=>{cancelAnimationFrame(raf);raf=0;toggle.textContent='播放'}
    toggle.onclick=()=>{
      if(raf)return pause()
      let start=performance.now(),t=Number(range.value)
      if(t>=limit)t=0
      toggle.textContent='暂停'
      const tick=now=>{
        if(el.closest('section').hidden)return pause()
        t+=Math.max(0,now-start)*.06*Number(speed.value);start=now
        range.value=String(Math.min(limit,Math.floor(t)));render()
        if(t>=limit)pause()
        else raf=requestAnimationFrame(tick)
      }
      raf=requestAnimationFrame(tick)
    }
    for(const button of el.querySelectorAll('[data-tick]'))button.onclick=()=>{pause();range.value=button.dataset.tick;render()}
    range.oninput=()=>{pause();render()}
    range.onkeydown=e=>e.stopPropagation()
    speed.onkeydown=e=>e.stopPropagation()
    render()
  }
}
