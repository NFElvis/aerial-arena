// Optional isolated WebGL check. No game page, pointer events, keyboard
// events or audio. Run once from the repository root, serially.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {windowedPage} from './windowed.mjs'

const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const js=await build({stdin:{resolveDir:process.cwd(),contents:`
  import * as T from 'three'
  import {LaserBeams} from './src/beam.ts'
  const renderer=new T.WebGLRenderer({antialias:false})
  const scene=new T.Scene(),beam=new LaserBeams()
  const wall=new T.Mesh(new T.PlaneGeometry(30,30),new T.MeshBasicMaterial())
  wall.position.z=-20
  scene.add(beam,wall)
  const gl=renderer.getContext()
  window.measure=({h=720,offset=0,sky,view='side'})=>{
    const w=h*16/9
    renderer.setSize(w,h,false)
    renderer.setClearColor(sky)
    const camera=view==='hangar'?new T.OrthographicCamera(-2,2,1.125,-1.125,.1,120):
      new T.PerspectiveCamera(55,16/9,.3,48000)
    const focus=h*.5*camera.projectionMatrix.elements[5]
    const row=(w,h)=>new Uint8Array(w*h*4)
    const pixels=row(w,24)
    const read=()=>{
      renderer.render(scene,camera)
      gl.readPixels(0,h/2-12,w,24,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    }
    // Subtract the real clear colour rather than assuming a specific
    // colour space. Test the whole projected stroke, including both ends.
    wall.visible=view==='hidden'
    beam.count=0;beam.flush(h);read()
    const baseline=pixels.slice()
    const y=offset*700/focus
    let a=new T.Vector3(-525,y,-700),b=new T.Vector3(525,y,-700)
    if(view==='hangar'){a.set(-1,0,-45);b.set(1,0,-47)}
    if(view==='stern'||view==='head'){
      a.set(5,0,-22);b.set(5,0,-1072)
      if(view==='head')[a,b]=[b,a]
    }
    if(view==='behind'){a.set(1,0,8);b.set(-1,0,42)}
    beam.emit(a,b);beam.flush(h);read()
    const screen=p=>(p.clone().project(camera).x+1)*w*.5
    const ends=[screen(a),screen(b)].sort((x,y)=>x-y)
    let weakest=255,peak=0,thin=24,wide=0,visible=0,stray=0
    for(let x=0;x<w;x++){
      let contrast=0,n=0
      for(let j=0;j<24;j++){
        const i=4*(j*w+x)
        const signed=.2126*(pixels[i]-baseline[i])+.7152*(pixels[i+1]-baseline[i+1])+
          .0722*(pixels[i+2]-baseline[i+2])
        contrast=Math.max(contrast,sky===0xf6f2e6?-signed:signed)
        if(Math.abs(signed)>=19)n++
      }
      visible+=n
      if(x<ends[0]-1||x>ends[1]+1)stray+=n
      if(x<ends[0]+2||x>ends[1]-2)continue
      weakest=Math.min(weakest,contrast);peak=Math.max(peak,contrast)
      thin=Math.min(thin,n);wide=Math.max(wide,n)
    }
    return {weakest,peak,thin,wide,visible,stray,error:gl.getError()}
  }
`},bundle:true,write:false,platform:'browser'})
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
try{
  const page=await windowedPage(browser,{viewport:{width:640,height:360}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto('data:text/html,<title>Beam test</title>')
  const unlocked=()=>page.evaluate(()=>!document.pointerLockElement&&!Element.prototype.requestPointerLock)
  assert.ok(await unlocked())
  await page.addScriptTag({content:js.outputFiles[0].text})
  for(const sky of [0xf6f2e6,0x132336]){
    for(const sample of [
      {h:360,offset:0},{h:360,offset:.5},{h:720,offset:.25},{h:1080,offset:.5},
      {view:'stern'},{view:'head'},{view:'hangar'},{view:'hidden'},{view:'behind'}
    ]){
      const p=await page.evaluate(args=>window.measure(args),{sky,...sample})
      console.log(sky.toString(16),sample,p)
      assert.equal(p.error,0)
      assert.equal(p.stray,0,'光束超出实际发射口或终点')
      if(['hidden','behind'].includes(sample.view)){
        assert.equal(p.visible,0,'遮挡物后或相机背后的光束仍可见')
      }else{
        assert.ok(p.visible>0&&p.thin>=1&&p.wide<=7,'光束断开或过宽')
        assert.ok(p.weakest>(sky===0xf6f2e6?42:70),'亮暗背景下对比不足')
      }
    }
  }
  assert.ok(await unlocked())
  assert.deepEqual(errors,[])
}finally{await browser.close()}
