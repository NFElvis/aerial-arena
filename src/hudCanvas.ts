import {clamp} from './core.ts'

// Leave historical builds and their archived instruction tracks intact.
declare const R122_EDITION:boolean
export const conciseHud=typeof R122_EDITION!=='undefined'&&R122_EDITION
export type Context=CanvasRenderingContext2D
export const tau=Math.PI*2
export const phosphor='#fffef8',white='#ffffff',pale='#e0e5ef',amber='#ffcb79',coral='#ff8269',skyBlue='#a9c7ff'
export const backing='#08111c80'
export const numbers='"Bahnschrift", "DIN Alternate", Arial, sans-serif'
export const face='"Microsoft YaHei UI", "PingFang SC", Arial, sans-serif'

// Compact layouts keep the instruments clear of controls. The scrubber is
// measured when it changes size, never during a normal animation frame.
export type ThumbArea={stickX:number,stickTop:number,keysLeft:number,keysTop:number,throttleTop:number,right:number,toolsBottom:number}
export function hudLayout(w:number,h:number,watch=false,touch=false,bar=0,thumbs?:ThumbArea){
  const compact=w<1040||h<565,tiny=w<540
  const unit=clamp(Math.min(w/1240,h/735),.88,1.52)
  const docked=watch&&w<740
  const pad=Math.round(clamp(w*(compact?.021:.031),10,82))
  const reserve=touch?(h<530?130:w<510?180:211):docked?bar:0
  const lower=h-reserve-Math.max(10,Math.min(h*.042,38*unit))
  const bottom=thumbs?thumbs.keysTop-9:lower
  const dense=tiny||w<740||touch&&h<550||h<430
  const radius=Math.round(Math.min(dense?52:compact?66:95*unit,w*(tiny?.13:.081),h*(compact?.116:.123)))
  const rx=thumbs?Math.round(thumbs.stickX):pad+radius+(compact?7:9)
  const ry=thumbs?Math.round(thumbs.stickTop-radius-22):lower-radius-(compact?8:13)
  const tight=dense&&bottom<h*.49+176
  const width=touch?Math.round(clamp(w*.215,120,182)):dense?Math.min(150,Math.floor(w*.411),tight?Math.max(122,w*.238):w>=740?w*.195:160):
    compact?Math.min(186,Math.floor(w*.19)):Math.round(223*unit)
  const right=thumbs?.right??w-pad
  // When the replay bar or the touch pads raise the lower instruments
  // into the flight director, reserve a horizontal lane between them.
  const tapeLimit=tight||touch?Math.max(62,w*.5-Math.max(rx+radius,w-right+width)-(dense?40:65)):w*.5-57
  const tapeOffset=Math.min(322*unit,w*(tiny?.328:.267),tapeLimit)
  const headingY=Math.round(clamp(h*.049,19,65))
  return {w,h,unit,compact,dense,tiny,rx,ry,radius,right,width,pad,bottom,headingY,watch,touch,thumbs,tapeLimit,tapeOffset}
}
export type Layout=ReturnType<typeof hudLayout>

export function label(g:Context,value:string,x:number,y:number,size:number,color=white,
                      align:CanvasTextAlign='center',mono=false,outline=true,maxWidth?:number){
  g.font=(mono||size>=16?'600 ':'500 ')+Math.round(size*4)/4+'px '+(mono?numbers:face)
  g.textAlign=align;g.textBaseline='middle'
  if(outline){
    g.lineJoin='round';g.lineWidth=Math.max(2,size*.138);g.strokeStyle='#080e1eba'
    if(maxWidth)g.strokeText(value,x,y,maxWidth)
    else g.strokeText(value,x,y)
  }
  g.fillStyle=color
  if(maxWidth)g.fillText(value,x,y,maxWidth)
  else g.fillText(value,x,y)
}

export function stroke(g:Context,ink:string,width=1,rim=0,path?:Path2D){
  if(rim){
    g.strokeStyle='#0a1224a8';g.lineWidth=width+rim
    if(path)g.stroke(path)
    else g.stroke()
  }
  g.strokeStyle=ink;g.lineWidth=width
  if(path)g.stroke(path)
  else g.stroke()
}

export function segment(g:CanvasPath,x:number,y:number,toX:number,toY:number){
  g.moveTo(x,y);g.lineTo(toX,toY)
}

export function arc(g:Context,x:number,y:number,r:number,start:number,end:number,ink:string,width=1,fill=''){
  g.beginPath();g.arc(x,y,r,start,end)
  if(fill){g.fillStyle=fill;g.fill()}
  stroke(g,ink,width)
}

export function polygon(g:Context,points:[number,number][]){
  g.beginPath()
  for(let j=0;j<points.length;j++){
    const [x,y]=points[j]
    if(j)g.lineTo(x,y)
    else g.moveTo(x,y)
  }
  g.closePath()
}
