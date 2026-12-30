import * as T from 'three'
import {atStation} from './aceModelPanels.ts'
import {X39_Wing,X39_Tail,X39_Canard} from './aceModel39Layout.ts'

// Independent top, belly and fin coatings. 80 texels/m, including bleeds.
// The common workshop projects geometry to a 20.48 × 25.6 m reference
// rectangle before hinging the surfaces. XF-39 uses a wider centred field.
export const obsidianUV=(u:number,v:number):[number,number]=>[.1+.8*u,.1+.8*v]
const carbon='#101520',brass='#ffb332',gilt='#ffe394',fire='#ff361a',iron='#2a303c'
type Point=[number,number]
type C=CanvasRenderingContext2D
function texture(ctx:C,paint=true){
  const t=new T.CanvasTexture(ctx.canvas)
  if(paint)t.colorSpace=T.SRGBColorSpace
  t.anisotropy=8
  return t
}
export function obsidianPanels(){
  function surface(color:string){
    const c=document.createElement('canvas')
    c.width=2048;c.height=2560
    const ctx=c.getContext('2d')!
    ctx.fillStyle=color;ctx.fillRect(0,0,c.width,c.height)
    ctx.setTransform(80,0,0,80,1024,1436)
    return ctx
  }
  const top=surface('#161c26'),bottom=surface('#313a45'),aux=surface('#808080')
  const all=[top,bottom,aux]
  let seed=391911
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  function path(g:C,p:Point[]){
    g.beginPath()
    for(const [x,z] of p)g.lineTo(x,z)
  }
  function stroke(g:C,color:string,w:number,p:Point[]){
    path(g,p);g.strokeStyle=color;g.lineWidth=w;g.stroke()
  }
  function fill(g:C,color:string,...p:Point[]){
    path(g,p);g.closePath();g.fillStyle=color;g.fill()
  }
  function seam(p:Point[],bolts=false,thick=.018){
    for(const g of [top,bottom]){
      stroke(g,'#040811cf',thick*1.4,p)
      stroke(g,'#e2f5ff62',thick*.66,p.map(([x,z])=>[x+.013,z+.017]))
    }
    stroke(aux,'#303030',thick*1.19,p)
    if(!bolts)return
    for(let i=1;i<p.length;i++){
      const [x,z]=p[i-1],dx=p[i][0]-x,dz=p[i][1]-z,l=Math.hypot(dx,dz)
      for(let j=.05;j<l-.05;j+=.118){
        const a=x+(dx*j-dz*.05)/l,b=z+(dz*j+dx*.05)/l
        top.fillStyle='#b8c4d36e';top.fillRect(a,b,.026,.026)
        aux.fillStyle='#333333';aux.fillRect(a,b,.023,.023)
      }
    }
  }
  for(const side of [1,-1]){
    for(const g of all){g.save();g.scale(side,1)}
    for(const g of [top,bottom]){
      // Split, intersecting falcon pinions. Deliberately keep the lettering
      // clear of the white-hot edge stripes at the swept tips.
      fill(g,'#202735',[0,-15],[1.2,-12],[2.85,-2.2],[2.32,6.9],[0,10])
      fill(g,carbon,[.36,-13],[1.64,-9.42],[2.55,-4.7],[3.51,-3],[3.61,7],[1,11])
      fill(g,brass,[.37,-14.6],[1.26,-11.78],[2.52,-4.7],[1.62,-7],[1.2,-10.38])
      fill(g,gilt,[.46,-14.15],[1.48,-10.9],[2.91,-3.58],[1.68,-7.45])
      fill(g,fire,[.16,-15],[.86,-12],[1.28,-9.98],[2.89,-2.38],[1.15,-9.8])
      fill(g,iron,[1.89,-8.8],[6.1,-6.77],[5.77,-5.38],[2.73,-4.6])
      fill(g,brass,[2.32,-9.25],[5.9,-7.3],[5.93,-5.39],[5.18,-5.07],[5.1,-6.42])
      fill(g,fire,[2.3,-5.12],[5.88,-6.38],[5.97,-5.38],[3.96,-5.04])
      fill(g,gilt,[3.1,-5.12],[5.9,-5.87],[5.97,-5.34])
      fill(g,'#202734',[3.5,-1.6],[12.2,-6.49],[12.12,-4.63],[7.44,4.2],[4.12,6])
      fill(g,carbon,[3.87,4.11],[12.3,-5.4],[7.45,4.11],[3.61,8.9])
      fill(g,brass,[4.96,-1.77],[8,-3.83],[12.38,-6.63],[12.28,-4.26],[9.47,-1.31],[10.65,-3.83],[7.73,-2.35])
      fill(g,gilt,[5.82,-2.31],[12.13,-6.52],[11.81,-5.7],[8.12,-2.92])
      fill(g,fire,[4.31,4.32],[10.95,-4.27],[9.18,-1.55],[12,-5.18],[10.9,-1.96],[7.15,4.68],[8.72,1.12],[5.02,5.19],[7.52,1.29])
      fill(g,brass,[5,5.77],[8.41,.9],[7.61,2.47],[6.2,4.95])
      fill(g,brass,[6.52,4.42],[10.76,-2.78],[10.61,-1.78],[8.39,1.92])
      fill(g,gilt,[7.76,3.18],[10.83,-2.94],[11,-2.61],[8.2,2.65])
      fill(g,fire,[4,9.3],[7.54,10.2],[7.88,12],[5.93,12.21])
      fill(g,brass,[3.52,5.88],[7.72,9.95],[7.98,11.25],[5.48,9.67])
      fill(g,brass,[2.83,10.22],[6.77,11.98],[5.62,13],[4.46,12.16])
      fill(g,gilt,[2.78,10.21],[6.3,11.52],[6.72,11.89])
      fill(g,'#39404a',[.63,-2.7],[1.23,-4.95],[1.54,-3.98],[1.28,7.01],[.96,9])
      fill(g,brass,[.59,-1.31],[1.51,-5.95],[1.88,-4.78],[1.25,1.65],[1.03,4.21],[1.11,-2.13])
      fill(g,fire,[1.43,2.57],[2.52,-4],[2.68,-3.45],[2.35,3.82],[2.11,1.21],[1.24,6.43])
      fill(g,brass,[2.99,-5.63],[3.51,-4.3],[3.64,5.96],[3.43,4.56],[3.24,-.17])
      fill(g,fire,[.11,-12.22],[.26,-10.36],[.41,-10.09],[.29,-9.31],[.06,-11.8])
      for(let i=0;i<4;i++)fill(g,brass,[2.21,4.16+i*.34],[2.88,4.64+i*.34],[2.83,4.88+i*.34],[2.2,4.3+i*.34])
      for(let i=0;i<3;i++)fill(g,brass,[.21,.83+i*.5],[.95,1.26+i*.5],[.95,1.4+i*.5],[.21,1.1+i*.5])
    }
    for(const rows of [X39_Canard,X39_Wing,X39_Tail]){
      const x0=rows[0][0],x1=rows.at(-1)![0]
      const pos=(x:number,k:number):Point=>{
        const [,lo,hi]=atStation(rows,x)
        return [x,lo+(hi-lo)*k]
      }
      const cut=[0,.086,.25,.54,.73,.82,.94,1]
      for(const k of cut)seam(rows.map(([x])=>pos(x,k)),k===.086||k===.82,k===.82?.033:.014)
      const steps=Math.round((x1-x0)*1.13)
      for(let j=0;j<steps;j++){
        const x=x0+(x1-x0)*j/steps,X=x+(x1-x0)/steps
        seam([pos(x,0),pos(x,.47),pos(x+.094,.56),pos(x+.094,1)],j%2===0)
        for(let k=1;k<cut.length;k++){
          const f=cut[k-1],b=cut[k]
          fill(top,random()<.45?'#09102232':'#abbeeb12',pos(x,f),pos(X,f),pos(X,b),pos(x,b))
        }
      }
    }
    for(let x=.19;x<3.5;x+=.44)seam([[x,-13],[x,-1.8],[x+.15,-1.4],[x+.15,1],[x,1.3],[x,10]],x<1)
    for(let z=-15.27;z<10;z+=.72+random()*.77)seam([[0,z],[.51,z],[.96,z+.3],[2.67,z+.3],[3.28,z+.72],[3.72,z+.72]],random()<.35)
    for(const [x,z,w,h] of [[1.1,-9.6,.61,.43],[2.4,-3.2,.43,.71],[.71,3.88,.86,1.19],[1.89,5.52,.62,.68],[7.17,-.57,.74,.45],[8.07,-1.67,.6,.44],[4.94,8.77,.69,.52]]){
      const a=x-w*.5,b=x+w*.5,d=z+h*.5,c=z-h*.5
      seam([[a+.1,c],[b-.1,c],[b,c+.1],[b,d-.1],[b-.1,d],[a+.1,d],[a,d-.1],[a,c+.1],[a+.1,c]],true,.024)
      top.fillStyle=brass;top.fillRect(a+.1,c+.08,w*.4,.045)
      for(let j=0;j<4;j++){top.fillStyle='#c6ccd89e';top.fillRect(a+.1,d-.1-j*.045,w*.52,.021)}
    }
    for(const g of all)g.restore()
  }
  for(const [x,z,size] of [[-7.51,.79,1.04],[7.6,.82,1.04]]){
    top.save();top.translate(x,z);top.rotate(Math.sign(x)*-.32)
    if(x<0){
      top.font='italic 900 '+size+'px Arial';top.textAlign='center';top.fillStyle='#ffe8ad'
      top.fillText('39',0,0)
      top.font='900 '+size*.13+'px monospace';top.fillText('V X  /  0 0 1',0,.19*size)
    }else for(const side of [1,-1]){
      top.save();top.scale(side,1)
      fill(top,brass,[0,-.85],[.24,-.44],[.82,-.82],[.37,-.03],[.24,-.18],[0,.29])
      fill(top,fire,[0,-.58],[.14,-.33],[.58,-.57],[.22,-.14],[0,.1])
      top.restore()
    }
    top.restore()
  }
  return {ink:texture(top),relief:texture(aux,false),belly:texture(bottom)}
}

export function obsidianFin(side:number){
  const c=document.createElement('canvas')
  c.width=c.height=512
  const g=c.getContext('2d')!
  g.fillStyle=carbon;g.fillRect(0,0,512,512)
  g.save()
  if(side<0){g.translate(512,0);g.scale(-1,1)}
  function mark(color:string,...p:Point[]){
    g.beginPath();for(const [x,y] of p)g.lineTo(x,y)
    g.fillStyle=color;g.fill()
  }
  mark(iron,[16,175],[440,147],[516,352],[150,500])
  mark(brass,[0,0],[512,0],[512,72],[69,92],[0,445])
  mark(fire,[28,361],[136,105],[512,83],[512,118],[188,144])
  mark(fire,[451,214],[512,96],[512,474],[107,510])
  mark(brass,[36,491],[512,293],[512,338],[402,412],[409,371])
  mark(gilt,[0,0],[512,0],[512,21],[0,34])
  for(let i=0;i<8;i++){
    g.fillStyle='#8994a140';g.fillRect(0,i*64,512,1.4)
    g.fillStyle='#03080ca8';g.fillRect(0,i*64+1.9,512,2.8)
    g.fillRect(55*i+33,0,2,512)
  }
  g.restore()
  g.fillStyle='#ffe7b8';g.font='italic 900 170px Arial';g.textAlign='center'
  g.fillText('39',256,301)
  g.font='bold 20px monospace';g.fillText('XF    /    001',256,337)
  return texture(g)
}
