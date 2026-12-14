import {fleet} from './fleet.ts'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {toDeg,type Plane} from './core.ts'
import {ground} from './terrain.ts'
import {glazing,makeCanopyGlass,canopyInteriorGeometry} from './realismGlass.ts'

type P=[number,number,number]
const V=T.Vector3
// Local coordinates around the pilot's eyes. The rim, bridge, canopy and
// instrument stack are geometry, so looking sideways reveals their depth.
export class Cockpit extends T.Group{
  display:T.CanvasTexture
  private glass=makeCanopyGlass()
  private shell=new T.MeshStandardMaterial({color:0x22282d,roughness:.73,metalness:.25})
  private trim=new T.MeshStandardMaterial({color:0x404b54,roughness:.48,metalness:.61})
  private airframe?:Plane['jet']
  constructor(){
    super()
    const shell=this.shell
    const carbon=new T.MeshStandardMaterial({color:0x101419,roughness:.9,metalness:.16})
    const rim=this.trim
    const nickel=new T.MeshStandardMaterial({color:0x88909b,roughness:.42,metalness:.88})
    const amber=new T.MeshBasicMaterial({color:0xff9c46})
    const led=new T.MeshBasicMaterial({color:0x7ce4d3})
    const combiner=new T.MeshBasicMaterial({color:0x46878b,transparent:true,opacity:.042,depthWrite:false})
    const pane=new T.MeshBasicMaterial({color:0xc4d8d6,transparent:true,opacity:.16,depthWrite:false})
    const canopyBow:P[]=[[.62,-.44,-.88],[.665,-.22,-.87],[.685,.052,-.82],[.627,.298,-.78],[.484,.463,-.736],[.22,.545,-.70],[0,.558,-.70]]
    const window=new T.Mesh(canopyInteriorGeometry(canopyBow),this.glass)
    this.add(window)
    const parts=new Map<T.Material,T.BufferGeometry[]>()
    const add=(mat:T.Material,g:T.BufferGeometry)=>{
      if(!parts.has(mat))parts.set(mat,[])
      if(!g.index)g.setIndex(Array.from({length:g.getAttribute('position').count},(_,i)=>i))
      parts.get(mat)!.push(g)
    }
    const block=(mat:T.Material,p:P,w:number,h:number,d:number,tilt=0,bank=0)=>{
      add(mat,new T.BoxGeometry(w,h,d).rotateX(tilt).rotateZ(bank).translate(...p))
    }
    const pipe=(mat:T.Material,pts:P[],r:number,smooth=true)=>{
      const path=new T.CatmullRomCurve3(pts.map(p=>new V(...p)))
      add(mat,new T.TubeGeometry(path,smooth?40:pts.length-1,r,10,false))
    }
    const fastener=(x:number,y:number,z:number,r=.004)=>{
      add(nickel,new T.CylinderGeometry(r,r,.003,8).rotateX(Math.PI/2).translate(x,y,z))
      block(carbon,[x,y,z+.0018],r*1.55,r*.36,.0007,0,x*7+y*17)
    }
    // Padded instrument brow with a recessed hood and a ribbed defroster.
    block(carbon,[0,-.54,-1.07],1.28,.33,.36)
    block(shell,[0,-.466,-1.015],.9,.258,.17)
    block(carbon,[0,-.378,-1.068],.98,.068,.31,-.092)
    block(rim,[0,-.356,-.916],.954,.008,.015)
    block(shell,[0,-.32,-1.136],.46,.074,.29,-.14)
    block(carbon,[0,-.313,-1.04],.405,.078,.21,-.13)
    block(rim,[0,-.298,-.932],.4,.008,.017)
    block(carbon,[0,-.288,-.935],.412,.014,.024)
    for(let i=-16;i<=16;i++)block(shell,[.0101*i,-.315,-.923],.005,.021,.013)
    const shield:P[]=[[-.193,-.294,-1.14],[-.193,.11,-1.22],[-.142,.156,-1.23],[.142,.156,-1.23],[.193,.11,-1.22],[.193,-.294,-1.14]]
    const wind=new T.BufferGeometry().setFromPoints(shield.map(p=>new V(...p)))
    wind.setIndex([0,2,1,0,3,2,0,4,3,0,5,4])
    this.add(new T.Mesh(wind,combiner))
    for(let i=0;i<5;i++)pipe(pane,[shield[i],shield[i+1]],.0019,false)
    for(const side of [-1,1]){
      const f=(p:P):P=>[p[0]*side,p[1],p[2]]
      const arch=canopyBow.map(f)
      pipe(carbon,arch,.042)
      pipe(rim,arch.map(([x,y,z])=>[x-side*.035,y-.01,z+.019] as P),.0086)
      pipe(shell,arch.map(([x,y,z])=>[x+side*.027,y,z+.037] as P),.016)
      const strip=new T.CatmullRomCurve3(arch.map(p=>new V(...p)))
      for(let i=0;i<17;i++){
        const bolt=strip.getPointAt((i+.39)/17)
        fastener(bolt.x,bolt.y,bolt.z+.043,.0056)
      }
      const rail=([[.43,-.355,-.925],[.56,-.334,-.86],[.66,-.303,-.78],[.72,-.282,-.58],[.735,-.27,-.17]] as P[]).map(f)
      pipe(shell,rail,.064)
      pipe(rim,rail.map(([x,y,z])=>[x,y+.055,z+.016] as P),.0076)
      block(carbon,f([.562,-.423,-.883]),.249,.202,.16,0,.24*side)
      block(shell,f([.581,-.363,-.8]),.21,.086,.049,0,.24*side)
      for(let i=0;i<10;i++){
        block(carbon,f([.507+i*.016,-.382+i*.004,-.774]),.009,.049,.01,0,.24*side)
      }
      block(carbon,f([.353,-.335,-1.032]),.209,.091,.167,-.11)
      block(shell,f([.353,-.33,-.939]),.19,.064,.022)
      for(let j=0;j<5;j++){
        const x=.288+j*.032
        block(carbon,f([x,-.33,-.926]),.028,.044,.012)
        block(j===0||j===4?(side>0?led:amber):rim,f([x,-.322,-.919]),.021,.005,.003)
        block(shell,f([x,-.338,-.917]),.016,.012,.013)
      }
      for(const x of [.266,.44])fastener(x*side,-.33,-.926)
      pipe(carbon,[f([.197,-.305,-1.01]),f([.211,-.232,-1.066]),f([.199,-.116,-1.174])],.014)
      pipe(rim,[f([.196,-.309,-.995]),f([.211,-.232,-1.05]),f([.199,-.116,-1.152])],.004)
      block(shell,f([.199,-.105,-1.165]),.027,.076,.048,-.18)
      fastener(.199*side,-.101,-1.14,.005)
      block(carbon,f([.208,-.303,-.917]),.05,.086,.047)
      add(rim,new T.CylinderGeometry(.018,.018,.025,18).rotateX(Math.PI/2).translate(.208*side,-.31,-.885))
      fastener(.208*side,-.31,-.87,.012)
      for(let i=0;i<6;i++){
        block(shell,f([.465,-.39-i*.017,-.866]),.037,.013,.037)
        block(i===0?amber:rim,f([.465,-.39-i*.017,-.846]),.024,.004,.005)
      }
    }
    const canvas=document.createElement('canvas')
    canvas.width=1024;canvas.height=224
    this.display=new T.CanvasTexture(canvas);this.display.colorSpace=T.SRGBColorSpace
    this.display.generateMipmaps=false;this.display.minFilter=T.LinearFilter
    block(carbon,[0,-.455,-.887],.883,.21,.044)
    block(shell,[0,-.45,-.865],.86,.184,.024)
    const face=new T.Mesh(new T.PlaneGeometry(.826,.181),new T.MeshBasicMaterial({map:this.display}))
    face.position.set(0,-.462,-.85)
    this.add(face)
    for(let j=-2;j<=2;j++){
      const x=j*.212
      fastener(x,-.363,-.851)
      if(Math.abs(j)===1)block(carbon,[x*.72,-.45,-.842],.019,.18,.017)
    }
    for(const [m,pieces] of parts)this.add(new T.Mesh(mergeGeometries(pieces),m))
  }
  update(a:Plane,angles:[number,number],stable:boolean,air:{inside:number;shade:number;humidity:number},time:number,moisture:boolean){
    const finish=glazing(air,moisture), uniforms=this.glass.uniforms
    uniforms.wet.value=finish.wet;uniforms.shade.value=finish.shade
    uniforms.time.value=time;uniforms.look.value.set(...angles)
    if(this.airframe!==a.jet){
      this.airframe=a.jet
      const finishes={
        falcon:[0x22282d,0x404b54],wisp:[0x272d2c,0x5b625b],volt:[0x292624,0x564f48],
        orca:[0x30322b,0x5e6657],raven:[0x262931,0x535464]
      }
      this.shell.color.setHex(finishes[a.jet][0]);this.trim.color.setHex(finishes[a.jet][1])
    }
    this.rotation.set(angles[1],-angles[0],0,'XYZ')
    this.position.set(stable?0:-.013*a.turn,stable?0:.009*a.lift,stable?0:-.024*a.surge)
    const g=(this.display.image as HTMLCanvasElement).getContext('2d')!
    const cyan='#a4ffe5',ice='#bddde6',gold='#ffc067'
    g.fillStyle='#07161e';g.fillRect(0,0,1024,224)
    g.font='bold 23px Consolas, monospace';g.textBaseline='middle'
    g.fillStyle=ice;g.fillText('VEL   KM/H',30,30);g.fillText('ALT     M',746,30)
    g.font='bold 53px Consolas, monospace';g.fillStyle=cyan
    g.fillText(String(Math.round(a.speed*3.6)).padStart(4,'0'),28,77)
    g.fillText(String(Math.round(a.y)).padStart(4,'0'),746,77)
    const status=(x:number,label:string,value:number,color:string)=>{
      g.fillStyle=color;g.font='bold 19px Consolas, monospace';g.fillText(label,x,130)
      for(let j=0;j<15;j++){
        g.fillStyle=j<15*value?color:'#273c43'
        g.fillRect(x+j*16,154,11,16)
      }
    }
    status(28,a.boosting?'AUG':'PWR',a.boosting?1:.5+.5*a.lever,a.boosting?gold:cyan)
    const clearance=Math.max(0,a.y-ground(a.x,a.z,a.map))
    status(747,'AGL '+Math.round(clearance),clearance/500,clearance<35?gold:cyan)
    g.fillStyle=gold;g.font='bold 22px Consolas, monospace';g.fillText(fleet[a.jet].code.replace('-',''),238,30)
    g.save();g.beginPath();g.rect(350,0,324,220);g.clip();g.translate(512,93)
    g.fillStyle='#123648';g.fillRect(-172,-98,344,220)
    g.rotate(a.bank+a.spin);g.translate(0,a.pitch*66)
    g.fillStyle='#624738';g.fillRect(-290,0,580,380)
    g.fillStyle=ice;g.fillRect(-278,-2,556,3)
    for(let j=-6;j<=6;j++)if(j)g.fillRect(j%2?-22:-46,j*24,j%2?44:92,2)
    g.restore();g.fillStyle=gold;g.fillRect(438,91,54,5);g.fillRect(532,91,54,5);g.fillRect(508,90,8,8)
    g.fillStyle='#0a1522';g.fillRect(470,0,84,34);g.fillStyle=cyan;g.font='bold 24px Consolas, monospace'
    g.fillText(String(Math.round((-a.yaw*toDeg+360)%360)).padStart(3,'0')+'°',485,18)
    this.display.needsUpdate=true
  }
}
