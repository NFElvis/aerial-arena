import type {Plane} from './core.ts'
import {buildings} from './regions.ts'
import {crossing} from './terrain.ts'

// The terrain, track lines and symbols all use the same horizontal scale.
// +Z is south in the game, just as +Y goes down in the chart image.
export const chartRange=(map:Plane['map'])=>map==='pillars'?1800:3300
export function chartOffset(dx:number,dz:number,yaw:number){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return {x:dx*c-dz*s,y:dx*s+dz*c}
}

export class TerrainChart{
  private ctx:CanvasRenderingContext2D
  private readonly width:number
  private tile:ImageData
  private x=Infinity
  private z=Infinity
  private band=-Infinity
  private map?:Plane['map']
  private field?:Float32Array
  constructor(c=document.createElement('canvas'),width=256){
    this.width=c.width=c.height=width
    this.ctx=c.getContext('2d')!
    this.tile=this.ctx.createImageData(width,width)
  }
  // Cache one local cutout of the terrain renderer's 24 km shadow grid.
  // A little hysteresis avoids repainting when hovering at a band boundary.
  private update(a:Plane,field:Float32Array,cell:number){
    const width=this.width
    this.field=field;this.map=a.map
    this.x=Math.round(a.x/cell)*cell
    this.z=Math.round(a.z/cell)*cell
    this.band=Math.round(a.y/80)*80
    const n=Math.sqrt(field.length),threshold=this.band-40
    const left=(n-width)/2+Math.round(this.x/cell),top=(n-width)/2+Math.round(this.z/cell)
    const data=this.tile.data
    for(let j=0;j<width;j++)for(let i=0;i<width;i++){
      const x=left+i,z=top+j,k=(j*width+i)*4,index=z*n+x,h=field[index]
      if(x<0||x>=n||z<0||z>=n||h<1){data[k+3]=0;continue}
      const north=z>0?field[index-n]:0,west=x>0?field[index-1]:0
      const high=h>=threshold,edge=high&&(north<threshold||west<threshold)
      const line=north<1||west<1||Math.floor(h/215)>Math.floor(Math.min(north,west)/215)
      const level=Math.min(1,h/1250)
      data[k]=high?edge?255:239:line?209:101+52*level
      data[k+1]=high?edge?219:155:line?220:118+57*level
      data[k+2]=high?edge?150:69:line?241:149+54*level
      data[k+3]=high?edge?247:182:line?173:73+87*level
    }
    const g=this.ctx
    g.putImageData(this.tile,0,0)
    if(a.map!=='city'&&a.map!=='coast')return
    const half=cell*width/2
    g.save()
    g.setTransform(1/cell,0,0,1/cell,(half-this.x)/cell,(half-this.z)/cell)
    if(a.map==='city'){
      // Preserve the real coastline in the relief field. Group low roofs
      // at radar scale and pick out the high towers and public waterfront.
      for(const b of buildings()){
        if(Math.abs(b.x-this.x)>half+b.rx||Math.abs(b.z-this.z)>half+b.rz)continue
        if(b.h<threshold&&b.kind<10&&b.h-b.base<52)continue
        g.fillStyle=b.h>=threshold?'#ffb766db':'#dce4fb96'
        g.fillRect(b.x-b.rx,b.z-b.rz,b.rx*2,b.rz*2)
      }
    }else{
      g.fillStyle=crossing.deck>=threshold?'#ffb766':'#fff9ef'
      g.fillRect(crossing.left,crossing.z-26,crossing.right-crossing.left,52)
      g.fillStyle=crossing.top>=threshold?'#ffb766':'#fff9ef'
      for(const x of crossing.towers)g.fillRect(x-42,crossing.z-63,84,126)
    }
    g.restore()
  }
  draw(g:CanvasRenderingContext2D,a:Plane,x:number,y:number,r:number,relief:Float32Array,panel=false){
    const cell=24000/Math.sqrt(relief.length),range=chartRange(a.map)
    if(this.map!==a.map||this.field!==relief||Math.abs(a.x-this.x)>680||Math.abs(a.z-this.z)>680||
       Math.abs(this.band-a.y)>56)this.update(a,relief,cell)
    g.save()
    g.translate(x,y)
    if(!panel){g.beginPath();g.arc(0,0,r-1,0,Math.PI*2);g.clip()}
    g.rotate(a.yaw)
    const scale=r/range,span=cell*this.width
    g.scale(scale,scale)
    g.drawImage(this.ctx.canvas,this.x-a.x-.5*span,this.z-a.z-.5*span,span,span)
    g.restore()
  }
}
