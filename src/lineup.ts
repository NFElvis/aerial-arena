import {jetIds,fleet,type Airframe} from './fleet.ts'
import {iconPaths} from './planform.ts'
import {revision as energyRevision} from './e6/revision.ts'
import {flightComparison} from './flightComparison.ts'

// The printable comparison and the inline table use the same measurements.
// Generate the photographic tiles only when the player requests a download.
export function lineup(out:HTMLCanvasElement,render?:(id:Airframe)=>HTMLCanvasElement|undefined){
  const W=out.width=1800,H=out.height=968
  const g=out.getContext('2d')!
  const sans='"Microsoft YaHei UI","PingFang SC",Arial,sans-serif'
  const mono='Consolas,monospace'
  function type(value:string,x:number,y:number,sz:number,ink:string,weight=600,align:CanvasTextAlign='left',family=sans){
    g.font=weight+' '+sz+'px '+family;g.fillStyle=ink;g.textAlign=align
    g.fillText(value,x,y)
  }
  const bg=g.createLinearGradient(0,0,W,H)
  bg.addColorStop(0,'#24303a');bg.addColorStop(.4,'#111b22');bg.addColorStop(1,'#091117')
  g.fillStyle=bg;g.fillRect(0,0,W,H)
  const white='#f2f8ff',hint='#a8c2d8'
  g.fillStyle='#ff7841';g.fillRect(47,43,6,45)
  type('苍穹竞技场',74,84,47,white,900)
  type(energyRevision+' 机动实测 · 海拔 1,500 米',360,83,30,hint)
  type('AERIAL ARENA    /    FLEET '+String(jetIds.length).padStart(2,'0'),1754,81,24,'#adc5d9',700,'right',mono)
  for(const [i,id] of jetIds.entries()){
    const spec=fleet[id],color=spec.color
    const x=44+345*i,cx=x+166
    g.save();g.beginPath();g.roundRect(x,126,332,747,9);g.clip()
    const fill=g.createLinearGradient(0,126,0,873)
    fill.addColorStop(0,'#2c3c48');fill.addColorStop(.47,'#22303a')
    fill.addColorStop(.61,'#18252e');fill.addColorStop(1,'#17232c')
    g.fillStyle=fill;g.fillRect(x,126,332,747)
    g.fillStyle=color;g.fillRect(x,126,332,4)
    const halo=g.createRadialGradient(cx,319,0,cx,319,199)
    halo.addColorStop(0,color+'46');halo.addColorStop(1,color+'00')
    g.fillStyle=halo;g.fillRect(x,133,332,382)
    for(let j=0;j<12;j++){
      g.fillStyle='#9edaff0c';g.fillRect(x+6+32*j,132,1,333);g.fillRect(x,142+32*j,332,1)
    }
    type(spec.code,x+20,177,29,color,800,'left',mono)
    type('0'+(i+1),x+310,176,24,'#88a7bf',600,'right',mono)
    g.save()
    g.shadowColor='#011226d9';g.shadowBlur=18;g.shadowOffsetY=22
    const thumbnail=render?.(id)
    if(thumbnail)g.drawImage(thumbnail,x-6,153,344,354)
    else{
      g.fillStyle=color;g.translate(cx,333);g.scale(12,12)
      for(const d of Object.values(iconPaths(id)))g.fill(new Path2D(d))
    }
    g.restore()
    type(spec.name,x+22,530,43,white,900)
    type(spec.role,x+310,527,26,color,700,'right')
    type(spec.design,x+23,569,22,hint,500)
    g.fillStyle='#ffffff21';g.fillRect(x+22,594,288,1)
    for(const [j,row] of flightComparison(id).entries()){
      const y=638+j*64
      type(row.label,x+22,y,22,'#bfd4e6',500)
      type(row.text+' '+row.unit,x+309,y,24,row.peak?'#ffb68b':white,700,'right',mono)
      g.fillStyle='#314d63';g.fillRect(x+22,y+13,288,5)
      g.fillStyle=color;g.fillRect(x+22,y+13,288*row.ratio,5)
    }
    g.restore()
  }
  type('均衡挂载，满油门，无加力。掉头 450 km/h 入弯，出弯 916 km/h 入弯，均转 180°。增速与反打从 666 km/h 开始。',46,929,21,hint,500)
  type('游戏内测试数据',1752,929,21,hint,600,'right')
}
