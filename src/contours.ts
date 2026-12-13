import type {Plane} from './core.ts'

// Use a small window into the same height field used for distant shadows.
// Move the window infrequently. Only pan and rotate the cached image for
// normal motion, including when the user looks to the side.
export const mapRadius=1800
const width=160
export class ValleyChart{
  private ctx:CanvasRenderingContext2D
  private tile:ImageData
  private x=Infinity
  private z=Infinity
  private band=-Infinity
  constructor(){
    const c=document.createElement('canvas')
    c.width=c.height=width
    this.ctx=c.getContext('2d')!
    this.tile=this.ctx.createImageData(width,width)
  }
  draw(g:CanvasRenderingContext2D,a:Plane,x:number,y:number,r:number,relief:Float32Array){
    const n=Math.sqrt(relief.length),cell=24000/n
    if(Math.abs(a.x-this.x)>680||Math.abs(a.z-this.z)>680||Math.abs(this.band-a.y)>50){
      this.x=Math.round(a.x/cell)*cell
      this.z=Math.round(a.z/cell)*cell
      this.band=Math.round(a.y/80)*80
      const x0=(n-width)/2+Math.round(this.x/cell),z0=(n-width)/2+Math.round(this.z/cell)
      const data=this.tile.data
      for(let j=0;j<width;j++)for(let i=0;i<width;i++){
        const idx=(z0+j)*n+x0+i,k=(j*width+i)*4,h=relief[idx]
        if(h<12){data[k+3]=0;continue}
        const edge=h>this.band-40,bright=edge&&(relief[idx-n]<this.band-40||relief[idx-1]<this.band-40)
        const level=Math.min(1,h*.0011)
        data[k]=edge?bright?255:213:62+52*level
        data[k+1]=edge?bright?207:129:125+91*level
        data[k+2]=edge?bright?118:67:141+82*level
        data[k+3]=edge?bright?248:196:42+99*level
      }
      this.ctx.putImageData(this.tile,0,0)
    }
    g.save()
    g.shadowColor='transparent'
    g.translate(x,y)
    g.beginPath();g.arc(0,0,r-1,0,Math.PI*2);g.clip()
    g.rotate(-a.yaw)
    const scale=r/mapRadius
    g.scale(scale,scale)
    const span=cell*width
    g.drawImage(this.ctx.canvas,this.x-a.x-.5*span,this.z-a.z-.5*span,span,span)
    g.restore()
  }
}
