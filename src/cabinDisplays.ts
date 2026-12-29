import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {display,auxiliary,instruments,panelMount,knobX,keyRows,keyGrid,panelKeyX,plateY,consoleRows,type Panel} from './cabinDimensions.ts'
import {attitudeDial,auxiliaryReading,needle} from './cabinDial.ts'
import {reflectionInputs,type Radiance} from './radiance.ts'
import {toDeg,clamp,type Match,type Slot,type Plane} from './core.ts'
import {inSight} from './sight.ts'
import {fleet} from './fleet.ts'
import {ground} from './terrain.ts'
import {chartRange} from './contours.ts'
import {Radar} from './radar.ts'
import {headingOf,shownThrottle,throttlePercent} from './flightInstruments.ts'
import {silhouette} from './conditionHud.ts'
import {recoveryCountdown} from './e8/afterburner.ts'
import {damageLevel,conditionInk} from './airframeDiagram.ts'
import {components} from './damage.ts'
import {hudLayout,arc,segment,tau,type Context,type Layout} from './hudCanvas.ts'

const W=698,H=256
const tiles=[[634,1],[634,65],[634,129],[634,193]]
const sideLabels=['LIGHTS','AUDIO','CABIN','DISPLAY','RADIO','AUX']
const screen=0,legend=1,lens=2,stencil=3,lcd=4,cover=5
const radarSpace={...hudLayout(170,144),rx:85,ry:72,radius:55,unit:1}
const ivory='#f1e6c1',dim='#c1b999',amber='#ffba65',orange='#ff8e44',gray='#9babb8'
const extent=(x:number,y:number,z:number,width:number,height:number)=>({x,y,z,width,height})
function keys(visit:(i:number,x:number,y:number)=>void){
  let n=0
  for(let i=0;i<4;i++)for(let j=0;j<2+i;j++)visit(n++,keyGrid.x+j*keyGrid.dx,keyGrid.y-i*keyGrid.dy)
}

// One draw for the glass faces and the lettering recessed into the keycaps.
// A separate set of coordinates lets light catch each lens independently.
export function panelGeometry(jet:Plane['jet']='falcon'){
  const faces:T.BufferGeometry[]=[]
  function place(p:Panel,sx:number,sy:number,w:number,h:number,kind=screen,tilt=0){
    const mesh=kind===lens?new T.CircleGeometry(p.width*.5,64):new T.PlaneGeometry(p.width,p.height)
    const uv=mesh.getAttribute('uv')
    const local=new Float32Array(uv.count*3)
    for(let i=0;i<uv.count;i++){
      local[i*3]=uv.getX(i);local[i*3+1]=uv.getY(i);local[i*3+2]=kind
      uv.setXY(i,(sx+uv.getX(i)*w)/W,1-(sy+(1-uv.getY(i))*h)/H)
    }
    mesh.setAttribute('panel',new T.BufferAttribute(local,3))
    if(kind===cover)mesh.translate(0,0,.011)
    faces.push(mesh.rotateX(tilt).applyMatrix4(panelMount(p)))
  }
  const panel=instruments(jet)
  place(panel.computer,2,1,200,107)
  place(panel.horizon,214,2,106,106,jet==='volt'?screen:lens)
  place(display.power,342,3,200,82)
  for(const [i,p] of auxiliary[jet].entries()){
    const [x,y]=tiles[i]
    place(p,x,y,62,62,p.round?lens:screen)
  }
  // Back-to-front within the same transparent draw. The gap between
  // phosphor and cover gives the glass real parallax under acceleration.
  for(const kind of [lcd,cover]){
    place(display.nav,1,110,170,144,kind)
    place(display.systems,177,110,170,144,kind)
  }
  for(let i=0;i<5;i++)place(extent((i-2)*.061,plateY,-.7711,.041,.032),360+i*48,95,42,33,legend)
  for(let j=0;j<2;j++){
    const side=2*j-1
    if(jet!=='wisp')for(const [i,y] of keyRows.entries()){
      place(extent(side*panelKeyX,y,-.7845,.035,.027),360+(3*j+i)*44,137,38,30,legend)
    }
    for(const [i,z] of consoleRows.entries()){
      place(extent(side*.561,-.586,z-.126,.168,.028),548,2+(3*j+i)*15,82,14,stencil,-Math.PI/2)
    }
    place(extent(side*knobX,-.563,-.8211,.051,.011),360+j*60,244,52,11,stencil)
  }
  if(jet!=='raven')keys((i,x,y)=>place(extent(x,y,-.821,.031,.025),358+(i%7)*38,179+Math.floor(i/7)*36,34,28,legend))
  const geometry=mergeGeometries(faces)
  for(const g of faces)g.dispose()
  return geometry
}

function glass(t:T.Texture,light:Radiance){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{...light.uniforms,atlas:{value:t}},
    vertexShader:`
      varying vec2 tc;
      varying vec3 panelCoord,eye,face;
      attribute vec3 panel;
      void main(){
        tc=uv; panelCoord=panel;
        face=normal;
        vec4 p=modelViewMatrix*vec4(position,1.);
        eye=-p.xyz*mat3(modelViewMatrix);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:reflectionInputs+`
      varying vec2 tc;
      varying vec3 panelCoord,eye,face;
      uniform sampler2D atlas;
      uniform mat4 modelMatrix;
      void main(){
        vec2 uv=panelCoord.xy;
        vec4 ink=texture2D(atlas,tc);
        float kind=floor(panelCoord.z+.5);
        if(kind==${cover}.){
          vec2 q=uv*2.-1.;
          float edge=1.-max(abs(q.x),abs(q.y));
          vec3 v=normalize(eye);
          vec3 n=normalize(face+vec3(q*.014,0.));
          vec3 ray=reflect(-v,n);
          vec3 sky=environmentBand(mat3(modelMatrix)*ray,.086);
          // The cabin sill blocks the lower hemisphere. Reflections
          // use the same skylight and terrain as the outside of the jet.
          float elevation=ray.y+.29*abs(ray.x);
          float slit=smoothstep(.058,.16,elevation);
          float rim=1.-smoothstep(.0,.106,edge);
          float fresnel=pow(1.-clamp(dot(n,v),0.,1.),3.);
          float shine=(.069+.23*fresnel)*slit+.012;
          float opacity=shine+.035+.44*rim;
          vec3 coat=sky*vec3(.62,.77,.89)*pow(shine/opacity,2.);
          gl_FragColor=vec4(coat,opacity);
        }else if(kind==${lcd}.){
          vec2 q=abs(2.*uv-1.);
          float edge=1.-max(q.x,q.y);
          float row=uv.y*96.;
          float lines=1.-smoothstep(.28,.5,fwidth(row));
          float gain=.86+.06*lines*cos(row*6.2831853);
          vec2 offset=vec2(.0011,.0027);
          vec3 halo=texture2D(atlas,tc+offset).rgb+texture2D(atlas,tc-offset).rgb;
          vec3 signal=(ink.rgb*gain+halo*.072)*mix(.22,1.,smoothstep(.0,.128,edge));
          gl_FragColor=vec4(signal,1.);
        }else if(kind==${legend}. || kind==${stencil}.){
          // Only the engraving transmits light. The key's own surface,
          // including its cast shadow, is visible between the letters.
          float intensity=kind==${stencil}. ? .38*skyStrength : .32+.17*skyStrength;
          gl_FragColor=vec4(ink.rgb*intensity,ink.a);
        }else{
          bool dial=kind==${lens}.;
          vec2 q=2.*uv-1.;
          float radius=length(q);
          float edge=1.-(dial?radius:max(abs(q.x),abs(q.y)));
          float inset=smoothstep(.01,.125,edge);
          vec3 v=normalize(eye);
          // Curved glass on the mechanical dial, lightly canted covers
          // on the flat displays. The reflected skyline follows the roll.
          vec2 slope=dial?q*.32+vec2(.045,.13):q*.022+vec2(0.,.32*v.y+.06);
          vec3 normal=normalize(vec3(slope,1.));
          vec3 ray=reflect(-v,normal);
          float opening=ray.y+.24*abs(ray.x);
          float arc=smoothstep(.065,.13,opening);
          float bow=1.-.81*smoothstep(.18,.23,opening)*(1.-smoothstep(.23,.265,opening));
          float window=arc*bow*smoothstep(.02,.16,abs(ray.x)+max(0.,ray.y-.18));
          vec3 sky=environmentBand(mat3(modelMatrix)*ray,dial?.09:.16);
          float f=1.-max(0.,dot(normal,v));
          vec3 glass=sky*((dial?.084:.035)+.28*f*f*f)*(.042+window);
          vec3 bleed=texture2D(atlas,tc+vec2(.00065,.0016)).rgb
                    +texture2D(atlas,tc-vec2(.00065,.0016)).rgb;
          vec3 lit=dial?ink.rgb*(.36+.35*skyStrength):(ink.rgb+.077*bleed)*.57;
          gl_FragColor=vec4(lit*mix(.28,1.,inset)+glass+vec3(.001,.0012,.0015),1.);
        }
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
  const fault=a.life<100
  const status=fault?'CHECK AIRFRAME':mask?'NO CONTACT':'SYSTEMS OK'
  const stateInk=fault?orange:mask?amber:ivory
  const vertical=(rise>0?'+':'')+rise
  const pitch=Math.round(a.pitch*toDeg)+'°'
  const code=fleet[a.jet].code
  if(a.jet==='wisp'){
    // A single flush widescreen with three columns. Compensate for the
    // wider physical aspect of this interchangeable central screen.
    g.scale(200/284,1)
    g.fillStyle='#101c2a';g.fillRect(0,0,284,107)
    g.fillStyle='#334861';g.fillRect(0,0,284,23)
    text(g,code,12,13,14,bright)
    text(g,'FLIGHT',142,13,13,cold,'center')
    text(g,clock,272,13,14,ivory,'right')
    for(const [i,[name,value]] of [['HDG',heading+'°'],['AGL',String(height)],['V/S',vertical]].entries()){
      const x=50+i*92
      if(i){g.fillStyle='#607089';g.fillRect(x-46,33,.8,38)}
      text(g,name,x,36,12,cold,'center')
      text(g,value,x,60,25,i===1&&height<100?amber:bright,'center',77)
    }
    g.fillStyle='#516881';g.fillRect(10,80,264,.8)
    text(g,'PIT '+pitch,12,93,13,cold)
    text(g,status,272,93,13,stateInk,'right')
  }else if(a.jet==='orca'){
    // The heavy cockpit has individual amber counter windows.
    text(g,code,9,14,14,ivory)
    text(g,'HDG '+heading,99,14,13,dim,'center')
    text(g,clock,191,14,13,ivory,'right')
    for(const [i,[name,value]] of [['AGL',String(height)],['V/S',vertical]].entries()){
      const x=9+i*96
      g.strokeStyle='#75624a';g.lineWidth=1;g.strokeRect(x,27,86,49)
      g.fillStyle='#2b1d12';g.fillRect(x+3,30,80,43)
      text(g,name,x+43,40,11,dim,'center')
      text(g,value,x+43,60,22,orange,'center',73)
    }
    text(g,pitch,10,92,13,ivory)
    text(g,status,190,92,12,stateInk,'right')
  }else if(a.jet==='volt'){
    text(g,code,11,16,14,amber)
    text(g,clock,189,16,14,dim,'right')
    const up=rise>=0
    g.fillStyle='#66432b';g.fillRect(10,30,180,1);g.fillRect(10,80,180,1)
    text(g,'HDG',12,44,11,dim);text(g,heading+'°',12,64,20,bright)
    text(g,'AGL',88,44,11,dim);text(g,String(height),88,64,20,ivory,'left',60)
    g.beginPath();segment(g,172,35,172,76);g.strokeStyle='#a98866';g.lineWidth=1.2;g.stroke()
    g.fillStyle=amber;g.fillRect(168,55,8,(up?-1:1)*Math.max(2,Math.min(18,Math.abs(rise)*.1)))
    text(g,vertical,11,94,12,ivory)
    text(g,status,190,94,12,stateInk,'right')
  }else{
    text(g,code,10,14,14,amber)
    text(g,a.jet==='raven'?'TEST':'FLT',83,14,13,dim)
    text(g,clock,190,14,14,ivory,'right')
    g.fillStyle='#ac935c8a'
    g.fillRect(10,25,180,.8);g.fillRect(10,82,180,.8)
    const info=[
      ['HDG',heading+'°','AGL',String(height)],
      ['PIT',pitch,'V/S',vertical],
      ['THR',throttlePercent(a)+'%','BST',Math.round(a.boost)+'%']
    ]
    for(let j=0;j<3;j++){
      const [l,b,r,c]=info[j],y=36+18.5*j
      text(g,l,10,y,12.7,dim)
      text(g,b,85,y,14.4,ivory,'right')
      text(g,r,109,y,12.7,dim)
      text(g,c,190,y,14.4,j===0&&height<100?amber:ivory,'right')
    }
    text(g,a.realistic?'SIM':'STD',10,95,12,dim)
    text(g,status,190,95,12.5,stateInk,'right')
  }
  // Fine horizontal addressing, visible during a downward glance.
  g.fillStyle='#0b101329'
  for(let y=0;y<107;y+=2)g.fillRect(0,y,200,.5)
  g.restore()
}

function power(g:Context,a:Plane){
  surface(g,342,3,200,82)
  for(const sign of [-1,1]){
    const x=100+sign*49,y=41,u=sign<0?(shownThrottle(a)+1)/2:clamp(a.boost/100,0,1)
    const tint=sign>0&&a.boosting?orange:amber
    const name=sign<0?'PWR':'AUG',reading=String(Math.round(u*100))
    if(a.jet==='raven'||a.jet==='orca'){
      g.save();g.translate(x,y)
      needle(g,name,reading,u,a.jet==='orca'?amber:ivory)
      g.restore()
      continue
    }
    if(a.jet==='wisp'){
      const row=sign<0?21:56
      text(g,name,10,row,13,cold)
      text(g,reading,189,row,19,ivory,'right')
      for(let j=0;j<20;j++){
        g.fillStyle=j<Math.round(u*20)?a.boosting&&sign>0?amber:cold:'#353b45'
        g.fillRect(48+j*5.1,row-6,3.8,12)
      }
      continue
    }
    if(a.jet==='volt'){
      text(g,name,x+10,19,13,dim,'center')
      text(g,reading,x+10,46,23,ivory,'center')
      for(let j=0;j<14;j++){
        g.fillStyle=j<Math.round(u*14)?tint:'#514639'
        g.fillRect(x-36,68-4.5*j,j%3?11:15,3.2)
      }
      g.fillStyle=tint;g.fillRect(x-9,65,39*u,2)
      continue
    }
    const start=tau*.35
    arc(g,x,y,28,start,start+tau*.8,'#605647',6)
    arc(g,x,y,28,start,start+tau*.8*u,tint,5)
    for(let i=0;i<=10;i++){
      const t=start+tau*.08*i,c=Math.cos(t),s=Math.sin(t)
      g.beginPath();segment(g,x+32*c,y+32*s,x+(i%5?34:36)*c,y+(i%5?34:36)*s)
      g.strokeStyle=dim;g.lineWidth=1.2;g.stroke()
    }
    text(g,reading,x,y,18,ivory,'center')
    text(g,name,x,y+25,11.5,dim,'center')
  }
  g.restore()
}

const cold='#c5d6ed',bright='#f0f4ff'
function field(g:Context,x:number){
  surface(g,x,110,170,144)
  g.fillStyle='#0e1928';g.fillRect(0,0,170,144)
  g.beginPath()
  for(let i=-5;i<=5;i++){
    segment(g,85+i*16,0,85+i*16,144)
    segment(g,0,72+i*16,170,72+i*16)
  }
  g.lineWidth=.7;g.strokeStyle='#a5bbda21';g.stroke()
}

function navigation(g:Context,radar:Radar,s:Match,id:Slot,history:Match[],mask:boolean,relief?:Float32Array){
  field(g,1)
  const a=s.p[id]
  radar.draw(g,s,id,history,radarSpace,mask,relief,true)
  const degrees=String(Math.round(headingOf(a.yaw))%360).padStart(3,'0')
  g.fillStyle='#09121fbd'
  g.fillRect(0,0,43,23);g.fillRect(120,0,50,23)
  g.fillRect(0,121,46,23);g.fillRect(111,121,59,23)
  text(g,'NAV',9,15,12,amber)
  text(g,degrees+'°',161,15,13.8,bright,'right')
  text(g,(chartRange(a.map)/1000).toFixed(1)+' KM',161,130,11.5,bright,'right')
  g.beginPath()
  for(let i=0;i<5;i++)segment(g,10+i*7,128,10+i*7,i%2?131:133)
  segment(g,10,128,38,128)
  for(const d of [-1,1]){
    for(let i=-4;i<=4;i++){
      const x=85+77*d,y=72+i*11
      segment(g,x,y,x-(i%2?3:6)*d,y)
    }
  }
  g.strokeStyle='#c0d6f6b0';g.lineWidth=1.15;g.stroke()
  g.restore()
}

const partCodes=['L','R','TL','EN','BD']
function systems(g:Context,a:Plane){
  field(g,177)
  const pct=Math.round(a.life),boost=a.realistic&&a.engine>=1?0:Math.round(a.boost)
  const aug=a.drain||a.boosting||boost<15?amber:cold
  g.fillStyle='#0b1321ce'
  g.fillRect(0,0,170,25);g.fillRect(0,116,170,28)
  text(g,fleet[a.jet].code,10,15,13,cold)
  text(g,'SYS',90,15,11.5,gray,'right')
  text(g,pct+'%',160,15,19,conditionInk(1-a.life/100,bright),'right')
  g.beginPath()
  segment(g,9,25,160,25);segment(g,9,116,160,116)
  segment(g,97,32,97,110)
  g.strokeStyle='#a3bad277';g.lineWidth=.85;g.stroke()
  g.save();g.translate(51,71)
  g.beginPath()
  for(const x of [-41,41])for(const y of [-38,38]){
    segment(g,x,y,x*.8,y);segment(g,x,y,x,y*.82)
  }
  g.strokeStyle='#92aaca9c';g.stroke()
  g.restore()
  silhouette(g,a,51,71,80,true)
  for(const [i,part] of components.entries()){
    const loss=damageLevel(a,part),n=Math.round((1-loss)*100),y=36+i*17
    const ink=conditionInk(loss,cold)
    text(g,partCodes[i],102,y,11.7,loss?ink:gray)
    text(g,n+'%',161,y,12.3,ink,'right')
    g.fillStyle=loss?ink:'#8ba2c57e';g.fillRect(125,y-3,1.75,6)
  }
  text(g,a.drain?'WAIT':a.boosting?'AUG':recoveryCountdown(a)||'BST',10,129,11.5,aug)
  for(let i=0;i<16;i++){
    g.fillStyle=i<Math.round(boost*.16)?aug:'#445064'
    g.fillRect(45+i*4.7,126,3.3,6)
  }
  text(g,boost+'%',161,129,12.5,aug,'right')
  g.restore()
}

function annunciators(g:Context,a:Plane,mask:boolean){
  g.clearRect(356,93,244,38)
  const flags=['FLY',a.manual?'MAN':'ASSIST',mask?'MASK':'NAV',a.boosting?'AUG':'PWR',a.life<100?'CHK':'SYS']
  for(let i=0;i<5;i++){
    const x=360+i*48
    const lit=i===4&&a.life<100||i===2&&mask||i===3&&a.boosting
    if(lit){g.fillStyle='#ffab45';g.fillRect(x,95,42,33)}
    text(g,flags[i],x+21,112,13.4,lit?'#17100d':i===0?amber:ivory,'center',39)
  }
}

// These tiles never change. Keep them outside the areas repainted in flight.
function legends(g:Context){
  for(const [i,name] of sideLabels.entries()){
    const y=9+i*15
    text(g,name,589,y,12,dim,'center',52)
    g.fillStyle='#b0a997';g.fillRect(549,y,11,1);g.fillRect(618,y,11,1)
  }
  text(g,'DISP',386,249.5,11,dim,'center')
  text(g,'PANEL',446,249.5,11,dim,'center')
  const labels=['PAGE','NAV','TRIM','DATA','BRT','DIM']
  for(let i=0;i<labels.length;i++)text(g,labels[i],379+i*44,152,12.5,ivory,'center',35)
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
  private jet:Plane['jet']='falcon'
  readonly mesh:T.Mesh
  // If a turn or a very narrow viewport crops a screen, relay only
  // that instrument. Reuse the already drawn pixels and terrain tile.
  repeat(g:Context,which:'nav'|'systems',layout:Layout){
    const {w,h,pad,bottom,unit}=layout
    const width=Math.round(Math.min(184*unit,w*.27,h*.24))
    const height=Math.round(width*144/170)
    const left=which==='nav'?pad:w-pad-width
    const top=Math.round(bottom)-height
    g.save()
    g.fillStyle='#070b12e0';g.fillRect(left-3,top-3,width+6,height+6)
    g.drawImage(this.g.canvas,which==='nav'?2:354,220,340,288,left,top,width,height)
    g.lineWidth=1;g.strokeStyle='#a5b5ce66'
    g.strokeRect(left-.5,top-.5,width+1,height+1)
    g.restore()
    return {left,top,right:left+width,bottom:top+height}
  }
  constructor(light:Radiance){
    const c=document.createElement('canvas')
    c.width=W*2;c.height=H*2
    const g=this.g=c.getContext('2d')!
    g.setTransform(2,0,0,2,0,0)
    legends(g)
    const t=this.texture=new T.CanvasTexture(c)
    t.colorSpace=T.SRGBColorSpace;t.minFilter=T.LinearFilter;t.generateMipmaps=false
    this.mesh=new T.Mesh(panelGeometry(),glass(t,light))
    this.mesh.renderOrder=1
  }
  update(s:Match,id:Slot,history:Match[],moving:boolean,relief?:Float32Array){
    const a=s.p[id]
    if(a.jet!==this.jet){
      this.jet=a.jet
      this.mesh.geometry.dispose()
      this.mesh.geometry=panelGeometry(a.jet)
      this.previous=-1
    }
    const frame=moving?Math.floor(s.tick/2):s.tick
    if(this.previous===frame&&this.moving===moving&&this.id===id&&this.owner===history[0]&&this.field===relief)return
    this.previous=frame;this.id=id;this.owner=history[0];this.moving=moving;this.field=relief
    const mask=!s.free&&!inSight(a,s.p[1-id]),g=this.g
    computer(g,a,mask,s.tick)
    power(g,a)
    navigation(g,this.radar,s,id,history,mask,relief)
    systems(g,a)
    annunciators(g,a,mask)
    for(const [i,p] of auxiliary[a.jet].entries()){
      const [x,y]=tiles[i]
      surface(g,x,y,62,62)
      g.scale(62/76,62/76)
      auxiliaryReading(g,a,p)
      g.restore()
    }
    g.clearRect(213,1,108,108)
    g.save();g.translate(267,55);g.scale(53/58,53/58);g.beginPath()
    if(a.jet==='volt')g.rect(-58,-58,116,116)
    else g.arc(0,0,58,0,tau)
    g.clip()
    attitudeDial(g,a)
    g.restore()
    this.texture.needsUpdate=true
  }
}
