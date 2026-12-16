import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {display,keyRows,keyGrid,panelKeyX,plateY,type Panel} from './cabinDimensions.ts'
import {attitudeDial} from './cabinDial.ts'
import {toDeg,clamp,type Match,type Slot,type Plane} from './core.ts'
import {inSight} from './sight.ts'
import {fleet} from './fleet.ts'
import {ground} from './terrain.ts'
import {chartRange} from './contours.ts'
import {Radar} from './radar.ts'
import {headingOf,shownThrottle,throttlePercent} from './flightInstruments.ts'
import {reserve} from './conditionHud.ts'
import {remaining,components} from './damage.ts'
import {hudLayout,arc,segment,tau,type Context} from './hudCanvas.ts'

const W=632,H=256
const radarSpace={...hudLayout(170,144),rx:72,ry:72,radius:53,unit:1}
const ivory='#f1e6c1',dim='#c1b999',amber='#ffba65',orange='#ff8e44',gray='#9babb8'
const extent=(x:number,y:number,z:number,width:number,height:number)=>({x,y,z,width,height})
function keys(visit:(i:number,x:number,y:number)=>void){
  let n=0
  for(let i=0;i<4;i++)for(let j=0;j<2+i;j++)visit(n++,keyGrid.x+j*keyGrid.dx,keyGrid.y-i*keyGrid.dy)
}

// One draw for the glass faces and the lettering recessed into the keycaps.
// A separate set of coordinates lets light catch each lens independently.
export function panelGeometry(){
  const faces:T.BufferGeometry[]=[]
  function place(p:Panel,sx:number,sy:number,w:number,h:number,kind=0,circle=false){
    const mesh=circle?new T.CircleGeometry(p.width*.5,64):new T.PlaneGeometry(p.width,p.height)
    const uv=mesh.getAttribute('uv')
    const local=new Float32Array(uv.count*3)
    for(let i=0;i<uv.count;i++){
      local[i*3]=uv.getX(i);local[i*3+1]=uv.getY(i);local[i*3+2]=kind
      uv.setXY(i,(sx+uv.getX(i)*w)/W,1-(sy+(1-uv.getY(i))*h)/H)
    }
    mesh.setAttribute('panel',new T.BufferAttribute(local,3))
    faces.push(mesh.translate(p.x,p.y,p.z))
  }
  place(display.computer,2,1,200,107)
  place(display.horizon,214,2,106,106,0,true)
  place(display.power,342,3,200,82)
  place(display.nav,1,110,170,144)
  place(display.systems,177,110,170,144)
  for(let i=0;i<5;i++)place(extent((i-2)*.061,plateY,-.7711,.041,.032),360+i*48,95,42,33,1)
  for(let j=0;j<2;j++)for(let i=0;i<3;i++){
    place(extent((2*j-1)*panelKeyX,keyRows[i],-.7845,.035,.027),360+(3*j+i)*44,137,38,30,1)
  }
  keys((i,x,y)=>place(extent(x,y,-.821,.031,.025),358+(i%7)*38,179+Math.floor(i/7)*36,34,28,1))
  const geometry=mergeGeometries(faces)
  for(const g of faces)g.dispose()
  return geometry
}

function glass(t:T.Texture){
  return new T.ShaderMaterial({
    uniforms:{atlas:{value:t}},
    vertexShader:`
      varying vec2 tc;
      varying vec3 panelCoord,eye;
      attribute vec3 panel;
      void main(){
        tc=uv; panelCoord=panel;
        vec4 p=modelViewMatrix*vec4(position,1.);
        eye=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 tc;
      varying vec3 panelCoord,eye;
      uniform sampler2D atlas;
      void main(){
        vec2 uv=panelCoord.xy;
        float key=panelCoord.z;
        float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
        vec3 p=texture2D(atlas,tc).rgb;
        vec3 bleed=texture2D(atlas,tc+vec2(.00065,.0016)).rgb
                  +texture2D(atlas,tc-vec2(.00065,.0016)).rgb;
        // A soft internal reflection is strongest at the upper bevel.
        float angle=1.-normalize(eye).z;
        float reflection=smoothstep(.47,1.03,uv.y-.22*uv.x+.27*angle);
        float rim=mix(.55,1.,smoothstep(.0,.063,edge));
        vec3 cover=vec3(.013,.016,.021)*(.18+reflection);
        vec3 lit=(p+.083*bleed)*mix(.535,.235,key);
        gl_FragColor=vec4(lit*rim+cover*mix(.92,.39,key),1.);
        #include <colorspace_fragment>
      }`
  })
}

function text(g:Context,value:string,x:number,y:number,size=13,color=ivory,align:CanvasTextAlign='left',max?:number){
  g.font='600 '+size+'px Consolas,"Lucida Console",monospace'
  g.fillStyle=color;g.textAlign=align;g.textBaseline='middle'
  if(max)g.fillText(value,x,y,max)
  else g.fillText(value,x,y)
}
function surface(g:Context,x:number,y:number,w:number,h:number){
  g.save();g.translate(x,y)
  g.beginPath();g.rect(0,0,w,h);g.clip()
  g.fillStyle='#0b1013';g.fillRect(0,0,w,h)
}

function computer(g:Context,a:Plane,mask:boolean,tick:number){
  surface(g,2,1,200,107)
  const heading=String(Math.round(headingOf(a.yaw))%360).padStart(3,'0')
  const height=Math.max(0,Math.round(a.y-ground(a.x,a.z,a.map)))
  const rise=Math.round(a.vy)
  const time=Math.floor(tick/60)
  const clock=[Math.floor(time/60),time%60].map(n=>String(n).padStart(2,'0')).join(':')
  text(g,fleet[a.jet].code,10,14,14,amber)
  text(g,'FLT',83,14,13,dim)
  text(g,clock,190,14,14,ivory,'right')
  g.fillStyle='#ac935c8a'
  g.fillRect(10,25,180,.8);g.fillRect(10,82,180,.8)
  const info=[
    ['HDG',heading+'°','AGL',String(height)],
    ['PIT',(a.pitch*toDeg).toFixed(0)+'°','V/S',(rise>0?'+':'')+rise],
    ['THR',throttlePercent(a)+'%','BST',Math.round(a.boost)+'%']
  ]
  for(let j=0;j<3;j++){
    const [l,b,r,c]=info[j],y=36+18.5*j
    text(g,l,10,y,12.7,dim)
    text(g,b,85,y,14.4,ivory,'right')
    text(g,r,109,y,12.7,dim)
    text(g,c,190,y,14.4,j===0&&height<100?amber:ivory,'right')
  }
  const fault=a.life<100
  text(g,a.realistic?'SIM':'STD',10,95,12,dim)
  text(g,fault?'CHECK AIRFRAME':mask?'NO CONTACT':'SYSTEMS OK',190,95,12.5,fault?orange:mask?amber:ivory,'right')
  // Fine horizontal addressing, visible during a downward glance.
  g.fillStyle='#0b101329'
  for(let y=0;y<107;y+=2)g.fillRect(0,y,200,.5)
  g.restore()
}

function power(g:Context,a:Plane){
  surface(g,342,3,200,82)
  for(const sign of [-1,1]){
    const x=100+sign*49,y=43,u=sign<0?(shownThrottle(a)+1)/2:clamp(a.boost/100,0,1)
    const tint=sign>0&&a.boosting?orange:amber
    const start=tau*.35
    arc(g,x,y,28,start,start+tau*.8,'#605647',6)
    arc(g,x,y,28,start,start+tau*.8*u,tint,5)
    for(let i=0;i<=10;i++){
      const t=start+tau*.08*i,c=Math.cos(t),s=Math.sin(t)
      g.beginPath();segment(g,x+32*c,y+32*s,x+(i%5?34:36)*c,y+(i%5?34:36)*s)
      g.strokeStyle=dim;g.lineWidth=1.2;g.stroke()
    }
    text(g,String(Math.round(u*100)),x,y,18,ivory,'center')
    text(g,sign<0?'PWR':'AUG',x,y+25,11.5,dim,'center')
  }
  g.restore()
}

function navigation(g:Context,radar:Radar,s:Match,id:Slot,history:Match[],mask:boolean,relief?:Float32Array){
  surface(g,1,110,170,144)
  const a=s.p[id]
  radar.draw(g,s,id,history,radarSpace,mask,relief)
  text(g,'NAV',163,12,10.5,amber,'right')
  text(g,(chartRange(a.map)/1000).toFixed(1),163,118,12,ivory,'right')
  text(g,'KM',163,131,10.5,dim,'right')
  g.restore()
}

function systems(g:Context,a:Plane){
  surface(g,177,110,170,144)
  reserve(g,a,45,68,39)
  const rows=['L','R','TAIL','ENG','HULL']
  for(let i=0;i<5;i++){
    const n=remaining(a,components[i])
    text(g,rows[i],93,22+19*i,11.5,gray)
    text(g,n+'%',163,22+19*i,12.7,n<100?amber:ivory,'right')
  }
  text(g,'AIRFRAME',9,127,13,dim)
  text(g,Math.round(a.life)+'%',162,127,16,a.life<100?amber:ivory,'right')
  g.restore()
}

function legends(g:Context,a:Plane,mask:boolean){
  const flags=['FLY',a.manual?'MAN':'ASSIST',mask?'MASK':'NAV',a.boosting?'AUG':'PWR',a.life<100?'CHK':'SYS']
  for(let i=0;i<5;i++){
    const x=360+i*48
    const lit=i===4&&a.life<100||i===2&&mask||i===3&&a.boosting
    g.fillStyle=lit?'#d98535':'#191b1c';g.fillRect(x,95,42,33)
    text(g,flags[i],x+21,112,12.6,lit?'#17100d':i===0?amber:dim,'center',37)
  }
  const labels=['PAGE','NAV','TRIM','DATA','BRT','DIM']
  for(let i=0;i<labels.length;i++)text(g,labels[i],379+i*44,152,11.6,dim,'center',34)
  const keys=['SEL','CLR','1','2','3','4','5','6','+','7','8','9','0','ENT']
  for(let i=0;i<keys.length;i++){
    const x=375+(i%7)*38,y=193+Math.floor(i/7)*36
    text(g,keys[i],x,y,keys[i].length===1?14.6:11.6,i===13?amber:ivory,'center',30)
  }
}

export class CabinDisplays{
  private g:Context
  private texture:T.CanvasTexture
  private radar=new Radar()
  private previous=-1
  private owner?:Match
  private id?:Slot
  private moving=false
  private field?:Float32Array
  readonly mesh:T.Mesh
  constructor(){
    const c=document.createElement('canvas')
    c.width=W*2;c.height=H*2
    const g=this.g=c.getContext('2d',{alpha:false})!
    g.setTransform(2,0,0,2,0,0)
    const t=this.texture=new T.CanvasTexture(c)
    t.colorSpace=T.SRGBColorSpace;t.minFilter=T.LinearFilter;t.generateMipmaps=false
    this.mesh=new T.Mesh(panelGeometry(),glass(t))
  }
  update(s:Match,id:Slot,history:Match[],moving:boolean,relief?:Float32Array){
    const frame=moving?Math.floor(s.tick/2):s.tick
    if(this.previous===frame&&this.moving===moving&&this.id===id&&this.owner===history[0]&&this.field===relief)return
    this.previous=frame;this.id=id;this.owner=history[0];this.moving=moving;this.field=relief
    const a=s.p[id],mask=!s.free&&!inSight(a,s.p[1-id]),g=this.g
    g.fillStyle='#12151a';g.fillRect(0,0,W,H)
    computer(g,a,mask,s.tick)
    power(g,a)
    navigation(g,this.radar,s,id,history,mask,relief)
    systems(g,a)
    legends(g,a,mask)
    g.save();g.translate(267,55);g.scale(53/58,53/58);g.beginPath();g.arc(0,0,58,0,tau);g.clip()
    attitudeDial(g,a)
    g.restore()
    this.texture.needsUpdate=true
  }
}
