// Exercise the same material as the game, including its real WebGL clipping,
// depth buffer and blend state. Inspect pixels before browser rescaling.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {windowedPage} from './windowed.mjs'
const {chromium}=await import(process.env.PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']})
try{
  const page=await windowedPage(browser,{viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const js=await build({stdin:{resolveDir:process.cwd(),contents:`
    import * as T from 'three'
    import {gunTracers,roundStyle} from './src/gunFlash.ts'
    const renderer=new T.WebGLRenderer({antialias:false})
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,16/9,.35,48000)
    const mesh=gunTracers(),object=new T.Object3D()
    mesh.frustumCulled=false
    mesh.count=1
    const wall=new T.Mesh(new T.PlaneGeometry(180,180),new T.MeshBasicMaterial({color:0x6080a0}))
    wall.position.z=-20
    scene.add(mesh,wall)
    renderer.setClearColor(0x6080a0)
    window.measure=({from,to,h=720,ord=1,occluded=false})=>{
      const w=h*16/9
      renderer.setSize(w,h)
      wall.visible=occluded
      mesh.material.uniforms.height.value=h
      const start=new T.Vector3(...from),end=new T.Vector3(...to)
      const style=roundStyle('stream',ord)
      object.position.copy(start).lerp(end,.5)
      object.lookAt(end)
      object.scale.set(style.width,style.width,start.distanceTo(end))
      object.updateMatrix()
      mesh.setMatrixAt(0,object.matrix)
      mesh.setColorAt(0,new T.Color(style.tint).multiplyScalar(style.light))
      mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
      const glow=mesh.geometry.attributes.luminous
      glow.setX(0,Number(style.luminous));glow.needsUpdate=true
      renderer.render(scene,camera)
      const gl=renderer.getContext(),pixels=new Uint8Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      let left=w,right=0,low=h,high=0,count=0,dark=0,max=0,core=0
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const r=pixels[4*(j*w+i)]
        if(r<94)dark++
        if(r>174)core++
        if(r<105)continue
        count++
        left=Math.min(left,i);right=Math.max(right,i)
        low=Math.min(low,j);high=Math.max(high,j)
        max=Math.max(max,r)
      }
      return {count,dark,max,core,width:count?right-left+1:0,height:count?high-low+1:0}
    }
  `},bundle:true,write:false,platform:'browser'})
  await page.addScriptTag({content:js.outputFiles[0].text})
  const measure=opts=>page.evaluate(o=>window.measure(o),opts)
  const aligned={from:[0,0,-520],to:[0,0,-555]}
  for(const h of [360,720,1440]){
    const a=await measure({...aligned,h})
    const b=await measure({from:aligned.to,to:aligned.from,h})
    console.log(h,a,b)
    assert.deepEqual(a,b)
    assert.ok(a.count>=4&&a.width<=Math.max(5,h/115)&&a.core<=Math.max(4,(h/240)**2)&&Math.abs(a.width-a.height)<=1)
    assert.ok(a.max>185&&a.dark===0)
  }
  const side=await measure({from:[-17,0,-260],to:[17,0,-260]})
  console.log('side',side)
  assert.ok(side.width>60&&side.height<=8&&side.max>210&&side.dark===0)
  for(const opts of [{...aligned,ord:2},{...aligned,occluded:true},
     {from:[0,0,60],to:[0,0,25]},{from:[-6,0,4],to:[-6,0,-2]}]){
    const r=await measure(opts)
    assert.equal(r.count+r.dark,0)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
