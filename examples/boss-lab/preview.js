import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'

const $=id=>document.getElementById(id)
const names={hull:'底盘',shell:'装甲',trackL:'左履带',trackR:'右履带',radar:'雷达',turretL:'左炮塔',turretR:'右炮塔',engine:'动力舱',mainGun:'主炮',breech:'炮闩'}
const title={...names,muzzle:'炮口',pivot:'俯仰轴'}
const ids=Object.keys(names),v=(x,y,z)=>new T.Vector3(x,y,z)
if(typeof window.createXingYue!=='function')throw Error('未找到 window.createXingYue(THREE)')
const model=window.createXingYue(T)
const {root,parts,anchors,boxes,pose}=model
if(!root?.isObject3D||typeof pose!=='function'||!Array.isArray(boxes))throw Error('缺少 root、pose 或 boxes')
for(const id of ids)if(!parts?.[id]?.isObject3D)throw Error('缺少部件 '+id)
for(const id of Object.keys(title))if(!anchors?.[id]?.isObject3D)throw Error('缺少锚点 '+id)
for(const b of boxes){
  if(!ids.includes(b.id)||!b.node?.isObject3D||!Array.isArray(b.size)||b.size.length!==3||b.size.some(n=>!Number.isFinite(n)||n<=0))throw Error('检查碰撞盒 '+b.id)
}
const r=new T.WebGLRenderer({canvas:$('model'),antialias:true,powerPreference:'high-performance'})
r.setClearColor(0x172834)
r.shadowMap.enabled=true
r.shadowMap.type=T.PCFShadowMap
r.toneMapping=T.ACESFilmicToneMapping
r.toneMappingExposure=1.12
const scene=new T.Scene(),cam=new T.PerspectiveCamera(32,1,.2,2400)
const controls=new OrbitControls(cam,r.domElement)
controls.minDistance=5;controls.maxDistance=645
controls.maxPolarAngle=Math.PI*.499
controls.zoomToCursor=true
controls.screenSpacePanning=true
const environment=new RoomEnvironment(),pmrem=new T.PMREMGenerator(r)
scene.environment=pmrem.fromScene(environment,.035).texture
scene.environmentIntensity=.57
pmrem.dispose();environment.dispose()
scene.fog=new T.FogExp2(0x172834,.00197)
scene.add(root,new T.HemisphereLight(0xd2e7ff,0x654938,1.51))
const key=new T.DirectionalLight(0xffeed7,3.05)
key.position.set(-90,150,-37);key.castShadow=true
Object.assign(key.shadow.camera,{left:-95,right:95,bottom:-95,top:95,near:30,far:350})
key.shadow.camera.updateProjectionMatrix()
key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.12;key.shadow.bias=-.00025
const rim=new T.DirectionalLight(0x8edaff,2.9)
rim.position.set(37,46,74)
scene.add(key,key.target,rim)
const floor=new T.Mesh(new T.PlaneGeometry(2500,2500),new T.MeshStandardMaterial({color:0x11232d,roughness:.92}))
floor.rotation.x=-Math.PI*.5;floor.receiveShadow=true;floor.position.y=-.07
scene.add(floor)
const grid=new T.GridHelper(1600,160,0x8eabac,0x688189)
grid.material.transparent=true;grid.material.opacity=.48;grid.material.depthWrite=false
scene.add(grid)
const bracket=new T.Mesh(new T.RingGeometry(74.5,74.77,128),new T.MeshBasicMaterial({color:0x67858c,transparent:true,opacity:.69}))
bracket.rotation.x=-Math.PI*.5;bracket.position.y=.03
scene.add(bracket)
const amber=new T.MeshBasicMaterial({color:0xf8a244})
for(let i=0;i<72;i++){
  const m=new T.Mesh(new T.BoxGeometry(i%9?.15:.55,.05,i%9?1.2:3.6),i%9?bracket.material:amber)
  m.rotation.y=i*Math.PI/36;m.position.set(Math.sin(m.rotation.y)*76,.055,Math.cos(m.rotation.y)*76)
  scene.add(m)
}
const volume=new T.Group()
scene.add(volume)
const frame=new T.EdgesGeometry(new T.BoxGeometry())
const outlines=boxes.map(b=>{
  const line=new T.LineSegments(frame,new T.LineBasicMaterial({transparent:true,opacity:.92,depthTest:false,depthWrite:false,fog:false,toneMapped:false}))
  line.renderOrder=12;line.matrixAutoUpdate=false
  volume.add(line)
  return {line,scale:new T.Matrix4().makeScale(...b.size),...b}
})
const tags=Object.entries(anchors).map(([id,node])=>{
  const el=document.createElement('span')
  el.textContent=title[id]??id
  $('tags').append(el)
  return {id,node,el}
})
const toggles={cut:false,labels:false,wire:false,alone:false}
const broken={}
let playing=false,cycle=false,cursor=0,dirty=true
let selected='',preset='hero'
let width=1,height=1
const set=(id,val)=>$(id).setAttribute('aria-pressed',String(!!val))
const invalidate=()=>{dirty=true}
controls.addEventListener('change',invalidate)
controls.addEventListener('start',()=>{preset=''})
const toRad=Math.PI/180
const orientation={hero:[-.94,.55,-.79],port:[-1,.13,0],top:[0,1,.00001],aft:[.44,.31,1]}
function aim(which){
  const dir=v(...orientation[which]).normalize()
  // Frame the actual box corners, including a raised or traversed gun.
  const corners=[]
  root.updateMatrixWorld(true)
  for(const b of boxes)if((!selected||b.id===selected)&&(!toggles.cut||b.id!=='shell')){
    for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])
      corners.push(v(x,y,z).multiply(v(...b.size)).applyMatrix4(b.node.matrixWorld))
  }
  if(!corners.length)corners.push(selected?anchors[selected].getWorldPosition(v()):v(0,12,0))
  const right=v().crossVectors(v(0,1,0),dir).normalize(),up=v().crossVectors(dir,right)
  const local=corners.map(p=>v(p.dot(right),p.dot(up),p.dot(dir)))
  const span=new T.Box3().setFromPoints(local),mid=span.getCenter(v())
  const center=right.multiplyScalar(mid.x).addScaledVector(up,mid.y).addScaledVector(dir,mid.z)
  const tilt=Math.tan(cam.fov*toRad/2)
  let dist=selected?26:90
  for(const p of local){
    p.sub(mid)
    dist=Math.max(dist,p.z+Math.max(Math.abs(p.x)/(.88*cam.aspect),Math.abs(p.y)/.74)/tilt)
  }
  controls.target.copy(center)
  cam.position.copy(center).addScaledVector(dir,dist)
  controls.update();preset=which;invalidate()
}
function resize(){
  width=Math.max(1,$('stage').clientWidth);height=Math.max(1,$('stage').clientHeight)
  cam.aspect=width/height;cam.updateProjectionMatrix()
  r.setPixelRatio(Math.min(2,devicePixelRatio||1,Math.sqrt(3200000/(width*height))))
  r.setSize(width,height,false)
  if(preset)aim(preset)
  invalidate()
}
function state(){
  let recoil=+$('recoil').value/100
  if(cycle){
    const p=cursor%12
    recoil=p<.14?Math.sin(.5*Math.PI*p/.14):p<1.26?.5+.5*Math.cos(Math.PI*(p-.14)/1.12):0
    $('recoil').value=String(Math.round(recoil*100))
  }
  const yaw=+$('yaw').value,pitch=+$('pitch').value
  $('oYaw').textContent=yaw+'°';$('oPitch').textContent=pitch+'°';$('oRecoil').textContent=Math.round(recoil*100)+'%'
  $('clock').textContent=cursor.toFixed(2).padStart(5,'0')+' / 12 s'
  pose({time:cursor,yaw:yaw*toRad,pitch:pitch*toRad,recoil,broken:{...broken}})
  parts.shell.visible=!toggles.cut
  root.visible=!toggles.alone
  root.updateMatrixWorld(true)
  volume.visible=toggles.alone||toggles.wire
  for(const {line,node,id,scale} of outlines){
    line.visible=(!selected||id===selected)&&(!toggles.cut||id!=='shell')
    line.material.color.setHex(broken[id]?0xff7950:id==='shell'?0xffbd62:0x64ffe5)
    line.matrix.multiplyMatrices(node.matrixWorld,scale)
    line.matrixWorldNeedsUpdate=true
  }
  for(const [k,b] of Object.entries(toggles))set(k,b)
  $('count').textContent=Object.values(broken).filter(Boolean).length+' / '+ids.length
  $('hint').textContent=selected?'聚焦 '+names[selected]+'　·　'+selected+'　·　'+boxes.filter(b=>b.id===selected).length+' 个盒子':
    volume.visible?'青色为机构，金色为外壳，橘红为损毁状态。':'每格 10 米。轮廓盒只用于检查覆盖与对齐。'
  for(const id of ids){
    set(id,broken[id]);$(id).lastChild.textContent=broken[id]?'损毁':'完好'
  }
}
function placeTags(){
  $('tags').hidden=!toggles.labels
  if(!toggles.labels)return
  const used=[]
  for(const {id,el,node} of tags){
    const q=node.getWorldPosition(v()).project(cam)
    el.hidden=selected&&selected!==id&&!(selected==='mainGun'&&['muzzle','pivot'].includes(id))||toggles.cut&&id==='shell'||Math.abs(q.x)>1||Math.abs(q.y)>1||Math.abs(q.z)>1
    if(el.hidden)continue
    let x=Math.max(7,Math.min(width-68,(q.x+1)*width/2)),y=Math.max(5,Math.min(height-27,(1-q.y)*height/2-11))
    for(let k=0;k<8&&used.some(([a,b])=>Math.abs(a-x)<62&&Math.abs(b-y)<23);k++)y+=24
    el.classList.toggle('destroyed',!!broken[id])
    el.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
    used.push([x,y])
  }
}
function render(){
  state()
  controls.update()
  r.render(scene,cam)
  placeTags()
  dirty=false
}
for(const [key,label] of Object.entries(names)){
  const b=document.createElement('button')
  b.id=key;b.append(label,document.createElement('span'));b.title=key
  b.onclick=()=>{broken[key]=!broken[key];invalidate()}
  $('parts').append(b)
  $('focus').add(new Option(label+'　/　'+key,key))
}
$('focus').onchange=()=>{
  selected=$('focus').value
  if(selected==='engine'||selected==='breech')toggles.cut=true
  if(selected==='shell')toggles.cut=false
  state()
  aim(['engine','breech','radar'].includes(selected)?'aft':selected.endsWith('R')?'aft':'hero')
}
for(const key of Object.keys(toggles))$(key).onclick=()=>{
  toggles[key]=!toggles[key]
  if(key==='wire')toggles.alone=false
  if(key==='alone')toggles.wire=false
  if(key==='cut'&&toggles.cut&&selected==='shell')selected=$('focus').value=''
  invalidate()
}
$('reset').onclick=()=>{
  selected=$('focus').value=''
  for(const k in toggles)toggles[k]=false
  aim('hero')
}
$('repair').onclick=()=>{for(const k of ids)broken[k]=false;invalidate()}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{
  if(b.dataset.view==='hero')selected=$('focus').value=''
  aim(b.dataset.view)
}
function play(on){
  playing=on
  $('play').textContent=playing?'暂停':'播放'
  invalidate()
}
$('play').onclick=()=>play(!playing)
$('start').onclick=()=>{play(false);cursor=0;$('time').value='0'}
$('time').oninput=()=>{play(false);cursor=+$('time').value}
for(const id of ['yaw','pitch','recoil'])$(id).oninput=()=>{
  if(id==='recoil')cycle=false
  if(preset){state();aim(preset)}
  invalidate()
}
$('pulse').onclick=()=>{cursor=0;cycle=true;play(true)}
$('neutral').onclick=()=>{
  cycle=false;$('yaw').value='0';$('pitch').value='12';$('recoil').value='0';invalidate()
}
state()
const size=new T.Box3().setFromObject(root).getSize(v())
$('extent').textContent='试制外廓　长 '+Math.round(size.z)+'　宽 '+Math.round(size.x)+'　高 '+Math.round(size.y)+' 米　 /　'+boxes.length+' 个盒子'
new ResizeObserver(resize).observe($('stage'))
resize();render()
let last=performance.now()
function draw(now){
  const dt=Math.min(.1,Math.max(0,(now-last)*.001));last=now
  if(playing){cursor=(cursor+dt)%12;$('time').value=String(cursor);invalidate()}
  if(dirty)render()
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
