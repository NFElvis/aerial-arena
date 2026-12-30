// 行岳 · 原创外形试制件。修改本文件后刷新旁边的预览.html。
// 坐标单位为米，原点在车体中央地面。+Y 上，−Z 前，+X 车体右侧。
// 入口和返回字段保持不变。几何、涂装、机构和盒子都可以更换。
// 此处仅定义美术表现，不涉及射击、命中、耐久或战斗规则。
window.createXingYue = function createXingYue(THREE) {
  'use strict'
  const T=THREE
  const root=new T.Group(),parts={},anchors={},boxes=[]
  root.name='行岳 · 试制 01'
  const tau=2*Math.PI
  const paint=0x64777a,light=0x97a5a0,face=0x465a60,edge=0x293d44
  const floor=0x182730,carbon=0x101a20,iron=0x39484d,amber=0xfb9b31,white=0xe4e9d8
  const metal=new Map(),batches=new Map(),rig=new T.Object3D()
  function material(c){
    if(!metal.has(c))metal.set(c,new T.MeshStandardMaterial({color:c,metalness:.38,roughness:.64}))
    return metal.get(c)
  }
  function group(parent,x=0,y=0,z=0){
    const g=new T.Group()
    parent.add(g);g.position.set(x,y,z)
    return g
  }
  function part(id,x=0,y=0,z=0,parent=root){
    const p=parts[id]=group(parent,x,y,z)
    p.name=id
    return p
  }
  function mark(id,parent,x=0,y=0,z=0){
    const n=anchors[id]=group(parent,x,y,z)
    n.name='anchor:'+id
    return n
  }
  // 每个盒子有独立的中心坐标系，与实物共用父节点。尺寸沿本地 XYZ。
  function bounds(id,parent,x,y,z,w,h,l){
    boxes.push({id,node:group(parent,x,y,z),size:[w,h,l]})
  }
  function mesh(parent,geo,c,x,y,z){
    const m=new T.Mesh(geo,typeof c==='number'?material(c):c)
    m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m)
    return m
  }
  // 同一个局部坐标系中的螺栓、装甲条和路轮共用几何及绘制批次。
  const cube=new T.BoxGeometry(1,1,1),round=new T.CylinderGeometry(1,1,1,24)
  function stamp(g,shape,c,x,y,z,w,h,l,rx=0,ry=0,rz=0){
    if(!batches.has(g))batches.set(g,new Map())
    const bucket=batches.get(g)
    if(!bucket.has(shape))bucket.set(shape,[])
    rig.position.set(x,y,z);rig.rotation.set(rx,ry,rz);rig.scale.set(w,h,l)
    rig.updateMatrix()
    bucket.get(shape).push([rig.matrix.clone(),new T.Color(c)])
  }
  const box=(g,c,x,y,z,w,h,l,rx=0,ry=0,rz=0)=>stamp(g,cube,c,x,y,z,w,h,l,rx,ry,rz)
  const cyl=(g,c,x,y,z,r,h,axis='y')=>stamp(g,round,c,x,y,z,r,h,r,axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0)
  function armor(g,c,x,y,z,w,h,l,cut=1){
    const s=new T.Shape(),u=w*.5,v=l*.5,d=Math.min(cut,u*.8,v*.8)
    s.moveTo(-u+d,-v)
    for(const [a,b] of [[u-d,-v],[u,-v+d],[u,v-d],[u-d,v],[-u+d,v],[-u,v-d],[-u,-v+d]])s.lineTo(a,b)
    s.closePath()
    const b=Math.min(.18,.14*h)
    const geo=new T.ExtrudeGeometry(s,{depth:h-2*b,bevelSegments:1,bevelThickness:b,bevelSize:b,steps:1})
      .rotateX(-Math.PI/2).translate(0,-h*.5+b,0)
    mesh(g,geo,c,x,y,z)
  }
  function strip(g,x,y,z,w,l,c=face){
    for(let i=0;i<8;i++)box(g,c,x,y,z+(i-3.5)*l/8,w,.24,l*.054,-.19)
  }
  function stencil(parent,text,x,y,z,width,height,turn=0){
    if(typeof document==='undefined')return
    const cv=document.createElement('canvas');cv.width=512;cv.height=128
    const pen=cv.getContext('2d')
    pen.font='900 92px Arial';pen.textAlign='center';pen.textBaseline='middle';pen.fillStyle='#f3e6bf'
    pen.fillText(text,256,69,480)
    const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace
    const m=mesh(parent,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),x,y,z)
    m.rotation.y=turn;m.castShadow=false
  }
  // 底盘和外壳。装甲包围动力模块，单独关掉 shell 可以看到内部。
  const hull=part('hull')
  armor(hull,floor,0,7,0,37,10,97,6)
  armor(hull,face,0,13,0,41,4,101,7)
  armor(hull,iron,0,16,-9,36,2,71,5)
  bounds('hull',hull,0,9,0,36,13,97)
  mark('hull',hull,0,8,-48)
  box(hull,edge,0,12,-49,26,5,5,.35)
  box(hull,amber,0,13,-51.28,12,.62,.5)
  for(const k of [-1,1]){
    for(const z of [-34,-10,14,37])box(hull,iron,18*k,8,z,15,4,4,0,0,k*.1)
    for(let j=0;j<5;j++)cyl(hull,light,k*(4+j*1.45),10,-51.37,.36,.3,'z')
    for(let j=0;j<6;j++)box(hull,amber,k*(9+j*1.15),15,-47,.65,.16,3,0,k*-.44)
  }
  const shell=part('shell')
  for(const k of [-1,1]){
    for(let i=0;i<6;i++){
      const z=-39+i*15.55
      armor(shell,i%2?paint:light,k*21.9,13.3,z,10,4.2,15.18,1.6)
      box(shell,edge,26.8*k,13,z,.58,2.9,11.8)
      box(shell,i===0||i===5?amber:paint,k*27.15,13.65,z,.22,.68,11.1)
      for(let j=-2;j<=2;j++)cyl(shell,white,27.15*k,12.5,z+j*2.12,.17,.3,'x')
      strip(shell,22*k,15.54,z,6.7,10)
    }
    bounds('shell',shell,k*21.9,13.3,0,10.5,4.5,93)
    armor(shell,face,k*13.2,18,0,6,3.4,60,2)
    for(let j=0;j<8;j++)box(shell,paint,k*13.2,19.9,-25.9+j*7.4,5.8,.45,6.9)
    bounds('shell',shell,k*13.2,18.3,0,6.3,4,60)
    for(let j=0;j<9;j++)box(shell,light,k*16.2,18,-28+j*7,.13,3.8,.13)
    for(let j=0;j<2;j++)box(shell,light,k*16.2,19.5-j*.62,0,.12,.12,56)
  }
  armor(shell,paint,0,18,-37.9,26,4.9,14.4,2.3)
  for(let i=-1;i<=1;i++)strip(shell,7.42*i,20.66,-38,6.32,9.84,edge)
  bounds('shell',shell,0,18,-37.9,26,5,14.4)
  mark('shell',shell,0,21,-38)
  // 前舱观测缝、检修走廊、护栏和吊环。用较小的重复件交代载具尺度。
  box(shell,edge,0,18.06,-45.26,18.74,2.31,.46)
  for(let j=-4;j<=4;j++){
    box(shell,carbon,j*1.91,18.09,-45.55,1.73,1.43,.24)
    box(shell,0x5d93a0,j*1.91,18.36,-45.71,1.5,.43,.13)
  }
  stencil(hull,'Y–01',0,8.36,-48.81,10.1,3.28,Math.PI)
  for(const k of [-1,1]){
    for(const z of [-36,36]){
      for(let j=0;j<5;j++)box(shell,iron,k*25.4,16.3,z-6+j*3,.17,1.81,.17)
      box(shell,amber,k*25.4,17.28,z,.21,.17,12.3)
      box(shell,iron,k*25.4,16.57,z,.16,.13,12.25)
    }
    for(let i=0;i<4;i++){
      const z=-8.9+i*9.11
      armor(shell,edge,k*19.44,16.28,z,3.88,1.93,8.22,.59)
      box(shell,face,k*19.44,17.27,z,3.12,.28,7.53)
      for(const d of [-1,1])box(shell,light,k*19.44,17.49,z+d*2.37,3.36,.17,.34)
    }
    for(let i=0;i<8;i++)box(shell,iron,16.4*k,14.91,-34.14+i*1.57,1.22,1.13,.43)
    for(const z of [-41.32,-30.73]){
      cyl(shell,carbon,k*10.71,20.95,z,1.28,.76)
      cyl(shell,iron,k*10.71,21.49,z,.99,.38)
      box(shell,amber,k*10.71,21.73,z,1.14,.21,.24)
    }
  }
  armor(hull,edge,0,15.18,14,18,2.28,15,2.68)
  for(let j=-2;j<=2;j++)box(hull,face,j*3.1,16.44,15,2.76,.68,13)
  // 6 组履带。鞋块按封闭路径定位，可直接跳到任意时刻。
  const belts=[]
  const wheelGeo=new T.BoxGeometry(7.8,.74,1.72)
  for(const side of [-1,1]){
    const id=side<0?'trackL':'trackR'
    const track=part(id,22.6*side,0,0)
    mark(id,track,4.21*side,6,0)
    for(let module=-1;module<=1;module++){
      const z=module*31.4
      const bogie=group(track,0,5.16,z)
      bounds(id,bogie,0,0,0,8.35,10.36,29.95)
      box(bogie,carbon,0,0,0,7.2,7.6,22)
      for(let j=-2;j<=2;j++){
        const axle=j*5.03,high=Math.abs(j)===2,level=high?0:-1.38,r=high?4.16:2.92
        cyl(bogie,carbon,0,level,axle,r,7.98,'x')
        cyl(bogie,iron,side*4,level,axle,r*.8,.35,'x')
        cyl(bogie,paint,side*4.15,level,axle,r*.47,.41,'x')
        cyl(bogie,high?amber:edge,side*4.38,level,axle,r*.25,.26,'x')
        for(let k=0;k<8;k++){
          const a=tau*k/8
          cyl(bogie,light,4.21*side,level+Math.cos(a)*r*.66,axle+Math.sin(a)*r*.66,.1,.17,'x')
        }
      }
      const shoes=new T.InstancedMesh(wheelGeo,material(iron),36)
      shoes.castShadow=shoes.receiveShadow=true
      shoes.frustumCulled=false
      shoes.instanceMatrix.setUsage(T.DynamicDrawUsage)
      bogie.add(shoes);belts.push({id,shoes,bogie,module})
    }
  }
  // 动力模块蓄在独立罩壳下，进气格栅留在壳上。
  const engine=part('engine',0,14,34)
  armor(engine,edge,0,3,0,25,5.8,23,2.3)
  for(const side of [-1,1]){
    for(let i=-2;i<=2;i++){
      const x=side*6.76
      cyl(engine,iron,x,6,i*3.76,1.59,8.1,'x')
      cyl(engine,amber,x,6,i*3.76,1.68,.37,'x')
    }
    for(let i=0;i<2;i++){
      const x=side*(3.9+i*5.2)
      cyl(engine,carbon,x,4.7,11,2.08,7,'z');cyl(engine,iron,x,4.7,14.6,2.13,.92,'z')
      cyl(engine,carbon,x,4.7,15.12,1.72,.2,'z')
    }
  }
  bounds('engine',engine,0,4,0,25,8,23);mark('engine',engine,0,8.5,6)
  armor(shell,paint,0,23,36,29.6,2.6,22,2.6)
  for(const side of [-1,1]){
    box(shell,face,side*13.83,18.9,36,1.74,6.6,20)
    strip(shell,side*6.44,24.36,36,10.1,16,carbon)
    bounds('shell',shell,side*13.83,18.9,36,1.74,6.6,20)
  }
  bounds('shell',shell,0,23,36,29.6,2.6,22)
  // 主炮总成。炮口和尾闩跟随同一后坐滑架，炮座不后退。
  const main=part('mainGun',0,17,-8)
  cyl(main,edge,0,1,0,11.82,3)
  cyl(main,amber,0,2.57,0,11.32,.35)
  cyl(main,iron,0,3.5,0,11.15,1.61)
  armor(main,paint,0,6,1,23.8,5.82,24,3.22)
  mark('mainGun',main,0,9,-9)
  bounds('mainGun',main,0,5,1,23.8,8,24)
  for(const side of [-1,1]){
    armor(main,face,side*8.85,10.9,.54,5.7,8.4,19.71,2)
    armor(main,paint,side*8.85,15.56,.54,5.05,.95,18.91,1.38)
    cyl(main,edge,side*11.31,11,0,3.92,1.84,'x')
    cyl(main,iron,side*12.32,11,0,3.42,.34,'x')
    cyl(main,amber,side*12.51,11,0,2.74,.13,'x')
    cyl(main,edge,side*12.62,11,0,2.47,.23,'x')
    stencil(main,'Y–01',side*12.78,11,0,4.64,1.22,side*Math.PI/2)
    for(let i=0;i<5;i++)box(main,amber,side*8.85,16.12,2+i*1.34,3.95,.08,.67,0,.24*side)
    bounds('mainGun',main,side*9,11,0,6.04,9,19.71)
  }
  const pivot=mark('pivot',main,0,12,0),slide=group(pivot)
  for(const [z,l,r,c] of [[-7,22,3.74,edge],[-16,11,3.52,face],[-29,18,2.62,iron],[-43,11,2.14,face],[-56,19,1.83,iron],[-66.3,5.3,2.48,edge]]){
    cyl(slide,c,0,0,z,r,l,'z')
    for(const k of [-1,1])cyl(slide,z===-66.3?amber:paint,0,0,z+l*.39*k,r*1.055,.55,'z')
  }
  cyl(slide,carbon,0,0,-69,1.96,.19,'z')
  cyl(slide,0x050b0d,0,0,-69.11,1.47,.06,'z')
  for(const k of [-1,1]){
    box(slide,paint,k*3.04,0,-17,1,2.1,18)
    cyl(slide,light,k*2.85,0,-30,.38,9,'z')
    box(slide,edge,k*2.58,0,-34.5,.96,1.32,1.41)
  }
  bounds('mainGun',slide,0,0,-16,7.7,7.7,39)
  bounds('mainGun',slide,0,0,-52.2,4.95,4.95,34.1)
  mark('muzzle',slide,0,0,-69.15)
  const breech=part('breech',0,0,7.87,slide)
  armor(breech,iron,0,0,0,10,7.54,11.5,2)
  for(let j=0;j<6;j++)box(breech,light,0,3.9,-4.6+1.69*j,8.04,.46,.7)
  box(breech,amber,0,0,5.86,7,6,.41)
  cyl(breech,carbon,0,0,6.4,2.42,.9,'z')
  cyl(breech,iron,0,0,6.93,1.91,.31,'z')
  for(let i=0;i<8;i++)cyl(breech,light,Math.cos(i*tau/8)*1.63,Math.sin(i*tau/8)*1.63,7.18,.13,.29,'z')
  bounds('breech',breech,0,0,.4,10,8.1,12.4)
  mark('breech',breech,0,2.7,6.43)
  const hood=group(shell,0,17,-8)
  armor(hood,paint,0,17.41,4.22,13.5,2.13,15.1,1.71)
  box(hood,light,0,14.91,11.21,13.2,4.8,1.21)
  strip(hood,0,18.64,6.17,8,6)
  bounds('shell',hood,0,17.41,4.22,13.5,2.13,15.1)
  // 两个独立的小型塔台。旋转只在美术预览中用于复查几何。
  const towers=[]
  for(const side of [-1,1]){
    const id=side<0?'turretL':'turretR'
    const p=part(id,side*21.16,15.55,-23)
    cyl(p,iron,0,1,0,4.82,2)
    armor(p,face,0,3.5,0,7.32,4.41,8,1.11)
    box(p,amber,0,4.63,0,7.49,.54,6.18)
    cyl(p,iron,0,5.87,1.04,1.85,.63)
    box(p,edge,0,6.56,1.04,2.62,1.45,2.61)
    box(p,0x458891,0,6.68,-.29,2.03,.61,.19)
    for(const k of [-1,1])cyl(p,light,k*2.8,6.41,2.56,.11,2.89)
    for(const k of [-1,1]){
      cyl(p,carbon,k*1.7,4.82,-7.9,.54,12.9,'z')
      cyl(p,iron,k*1.7,4.82,-13.91,.66,2.58,'z')
      cyl(p,light,k*1.7,4.82,-3.31,.82,4,'z')
    }
    mark(id,p,0,7.45,0);bounds(id,p,0,3.68,0,8.3,7.43,8.5)
    bounds(id,p,0,4.82,-9.7,4.92,1.44,11.2)
    towers.push({p,side,id})
  }
  const radar=part('radar',0,24.22,35.48)
  cyl(radar,edge,0,.75,0,4.19,1.68)
  box(radar,light,0,6.5,0,2.71,11,2.71)
  for(const k of [-1,1]){
    box(radar,face,k*2.3,6,0,1.12,11.92,1.82,0,0,k*.31)
    box(radar,amber,0,8.9+k*.73,0,3,.42,3)
  }
  const dish=group(radar,0,14,0)
  box(dish,edge,0,0,0,17.6,6.49,1.75)
  for(let i=-5;i<=5;i++)for(const k of [-1,1]){
    box(dish, i%3===0?paint:face,i*1.53,k*1.51,-.96,1.43,2.88,.41)
    box(dish,iron,i*1.53,k*1.51,.95,.21,2.92,.48)
  }
  for(const k of [-1,1])box(dish,amber,k*8.87,0,0,.41,6.68,1.86)
  box(dish,white,0,3.47,0,16,.36,.71)
  for(let j=-1;j<=1;j++)box(dish,carbon,0,j*1.8,-1.2,17.38,.12,.2)
  for(const k of [-1,1])box(dish,light,4.29*k,0,1.33,.35,10.21,.32,0,0,k*.98)
  mark('radar',dish,0,3.7,0)
  bounds('radar',radar,0,6,0,6,12,4);bounds('radar',dish,0,0,0,18,7,2.5)
  // 合批时保留机构父子关系和颜色。材质切换仅用于检查损毁位置。
  for(const [parent,shapes] of batches)for(const [geo,items] of shapes){
    const m=new T.InstancedMesh(geo,material(0xffffff),items.length)
    items.forEach(([matrix,color],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,color)})
    m.castShadow=m.receiveShadow=true
    parent.add(m)
  }
  batches.clear()
  const normal=new WeakMap(),scorched=new Map(),kits=[]
  for(const [id,p] of Object.entries(parts)){
    const tag=group(p)
    tag.name='broken:'+id
    const [x,y,z]=id==='mainGun'?[0,9,-8]:id==='hull'?[0,14,-40]:id==='shell'?[0,21,-35]:
      id==='engine'?[0,7,4]:id==='radar'?[0,16,0]:id==='breech'?[0,3,4]:id.startsWith('track')?[Math.sign(p.position.x)*4,6,0]:[0,6,0]
    tag.position.set(x,y,z)
    for(let i=0;i<5;i++){
      const m=mesh(tag,new T.TetrahedronGeometry(.88+i*.08),new T.MeshBasicMaterial({color:i%2?0xf17631:0xffb046}),
        i*.68-1.2,.6+Math.sin(i),Math.cos(i)*1.14)
      m.rotation.set(i,.82,i*3)
    }
    const nodes=[]
    function collect(o){
      if(o===tag||Object.values(parts).includes(o)&&o!==p)return
      if(o.isMesh){nodes.push(o);normal.set(o,o.material)}
      o.children.forEach(collect)
    }
    collect(p)
    kits.push({id,nodes,tag})
  }
  function burnt(m){
    if(!scorched.has(m)){
      const d=m.clone()
      d.color.multiplyScalar(.14);d.color.r+=.044
      if(d.emissive)d.emissive.setHex(0x210600)
      scorched.set(m,d)
    }
    return scorched.get(m)
  }
  function pose({time=0,yaw=0,pitch=0,recoil=0,broken={}}={}){
    main.rotation.y=hood.rotation.y=yaw
    pivot.rotation.x=broken.mainGun?-.11:pitch
    slide.position.z=recoil*4.8
    breech.rotation.z=broken.breech?.21:0
    dish.rotation.y=broken.radar?-.82:time*tau/12
    dish.rotation.z=broken.radar?-.61:0
    for(const {p,side,id} of towers){
      p.rotation.y=broken[id]?side*.46:side*.19+.38*Math.sin(time*tau/12+side)
      p.rotation.x=broken[id]?-.28:0
    }
    const r=4.68,half=10.1,l=4*half+tau*r
    for(const {id,shoes,bogie,module} of belts){
      const off=broken[id]?0:time/12
      bogie.rotation.x=broken[id]?module*.052:0
      for(let j=0;j<shoes.count;j++){
        const s=((j/shoes.count+off)%1+1)%1*l
        let y,z,angle
        if(s<2*half){y=r;z=s-half;angle=0}
        else if(s<2*half+Math.PI*r){angle=(s-2*half)/r;y=r*Math.cos(angle);z=half+r*Math.sin(angle)}
        else if(s<4*half+Math.PI*r){angle=Math.PI;y=-r;z=half-(s-2*half-Math.PI*r)}
        else{angle=Math.PI+(s-4*half-Math.PI*r)/r;y=r*Math.cos(angle);z=-half+r*Math.sin(angle)}
        rig.position.set(0,y,z);rig.rotation.set(angle,0,0);rig.scale.set(1,1,1)
        rig.updateMatrix();shoes.setMatrixAt(j,rig.matrix)
      }
      shoes.instanceMatrix.needsUpdate=true
    }
    for(const {id,nodes,tag} of kits){
      const failed=!!broken[id]
      tag.visible=failed
      for(const m of nodes)m.material=failed?burnt(normal.get(m)):normal.get(m)
    }
    root.updateMatrixWorld(true)
  }
  pose()
  return {root,parts,anchors,boxes,pose}
}
