import {clamp} from './core.ts'
import type {Layout} from './hudCanvas.ts'
import type {SeatLayout} from './combinerHud.ts'

export type Point={x:number,y:number}
type Mark=(Point&{back?:boolean})|undefined|null
type Warning={y:number,half:number,height:number}

// Keep the off-screen chevron and its single line of readings together.
// A direction just above the nose often shares its column with an alert.
export function edgeMarkerY(x:number,y:number,w:number,lane:{top:number,bottom:number},warning?:Warning){
  const pos=clamp(y,lane.top,lane.bottom-8)
  if(!warning||Math.abs(x-w/2)>warning.half+46)return pos
  const above=warning.y-warning.height-46,below=warning.y+warning.height+21
  if(pos<=above||pos>=below)return pos
  if(above>=lane.top&&(pos<warning.y||below>lane.bottom-8))return above
  return Math.min(below,lane.bottom-8)
}

// Keep the box on the aircraft. When either text row crosses a tape,
// group name and distance on the inboard side with one short leader.
export function markerLabel(x:number,y:number,size:number,width:number,tapes:Point[]){
  const dir=x<width/2?1:-1
  const tape=tapes.find(p=>Math.abs(x-p.x)<128&&Math.abs(y-p.y)<size+116)
  if(!tape)return
  const anchor=dir*Math.max(dir*x+size+18,dir*tape.x+80)
  return {x:anchor,y,dir}
}

// A single callout keeps the name and range together near the flight
// director. Find a free side without moving a symbol off its world point.
export function callout(x:number,y:number,size:number,layout:Layout,tapes:Point[],marks:Mark[],bottom:number,warning?:Warning,seat?:SeatLayout,top=0){
  const {w,h,dense,compact}=layout
  const half=dense?33:compact?39:47,dy=compact?9:10
  const clear=compact?33:42
  const optical=seat?.glass&&Math.abs(x-w/2)<286*seat.scale&&Math.abs(y-h/2)<152*seat.scale
  const tape=!dense&&!optical?markerLabel(x,y,size,w,tapes):undefined
  const inWay=marks.some(p=>p&&!p.back&&Math.abs(p.x-x)<size+78&&Math.abs(p.y-y)<size+62)
  const nearWarning=warning&&Math.abs(x-w/2)<warning.half+half+8&&Math.abs(y-warning.y)<warning.height+size+36
  if(!nearWarning&&!inWay&&!tape&&!optical&&y>size+Math.max(89,top+34)&&y+size+35<bottom&&x>half+10&&x<w-half-10)return
  const first=tape?.dir??(x<w/2-6?-1:1)
  const lo=compact?81:93,hi=Math.max(lo,Math.min(h-43,bottom-12))
  let best=Infinity,placed={x,y,dir:first,span:half*2,dy}
  for(const dir of [first,-first]){
    let tx=tape?.dir===dir?tape.x:x+dir*(size+(compact?16:23))
    if(optical)tx=w/2+dir*Math.max((x-w/2)*dir+size+23,278*seat.scale)
    const home=marks[0]
    if(home&&!home.back&&Math.abs(home.y-y)<62&&Math.abs(home.x-x)<82)
      tx=dir*Math.max(tx*dir,home.x*dir+clear+4)
    const cx=clamp(tx+dir*half,half+9,w-half-9)
    const shift=dense?61:36
    for(const offset of [inWay?-shift:0,0,shift,-73,73,-108,108,...(optical?[h/2-y-128*seat.scale]:[])]){
      const cy=clamp(y+offset,lo,hi)
      let penalty=(dir===first?0:28)+Math.abs(cy-y)*.39+Math.abs(cx-x)*.11
      if(inWay&&Math.abs(cy-y)<23)penalty+=24
      if(Math.abs(cx-w/2)<half+83&&cy<top+25)penalty+=1300
      if(optical&&Math.abs(cx-w/2)<154*seat.scale+half&&Math.abs(cy-h/2)<103*seat.scale)penalty+=800
      if(warning&&Math.abs(cx-w/2)<warning.half+half+8&&Math.abs(cy-warning.y)<warning.height+23)penalty+=1600
      if(Math.abs(cx-x)<half+size+5&&Math.abs(cy-y)<size+22)penalty+=800
      for(const p of marks)if(p&&!p.back){
        const dx=Math.abs(cx-p.x),dv=Math.abs(cy-p.y)
        if(dx<half+clear&&dv<clear+15)penalty+=1400
        if(!dense&&dx<half+140&&dv<23)penalty+=54
      }
      for(const p of tapes)if(Math.abs(cx-p.x)<half+(dense?37:69)&&Math.abs(cy-p.y)<(dense?53:85))penalty+=610
      if(penalty<best){
        placed={x:cx-dir*half,y:cy,dir,span:half*2,dy}
        best=penalty
      }
    }
  }
  return placed
}

// Keep off-screen directions and labels out of the radar, inspection
// diagram, touch pads and the replay transport's actual occupied area.
export function markerArea(l:Layout,x:number,barHeight:number,upperBar?:Pick<DOMRect,'left'|'bottom'>,seat?:SeatLayout,centre=0){
  const {w,h,rx,ry,radius,right,width,bottom,compact,dense,watch}=l
  const top=Math.max(upperBar&&x>upperBar.left-32?upperBar.bottom+26:0,
    x<(compact?162:232)?Math.max(89,l.headingY+(compact?65:84)):compact?74:86,
    Math.abs(x-w/2)<115?centre+27:0)
  let end=h-(compact?48:70)
  if(watch&&!upperBar&&barHeight>0&&(w<740||Math.abs(x-w*.5)<w*.27+42))end=Math.min(end,h-barHeight-h*.022-31)
  if(seat?.glass)end=Math.min(end,h*.5+seat.focal*clamp(.204+(Math.abs(x-w/2)/seat.focal-.27)*.68,.204,.61)-27)
  if(x<rx+radius+45)end=Math.min(end,ry-radius-44)
  if(l.thumbs&&x>l.thumbs.keysLeft-40)end=Math.min(end,l.thumbs.throttleTop-36)
  if(x>right-width-45)end=Math.min(end,bottom-(l.touch?108:dense?127:compact?176:246*l.unit))
  return {top,bottom:Math.max(top+17,end)}
}
