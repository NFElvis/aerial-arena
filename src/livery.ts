import type {Airframe} from './fleet.ts'
import {imagePaint,preset,ravenPrint,type Palette} from './paint.ts'
import {crew} from './challengers.ts'
import {ownerOf,drawBadge,tailNumber} from './acePaint.ts'

type Point=[number,number]
type Paint=Palette

// The five colour keys echo the aircraft selector. On the opposing side the
// whole paint scheme warms, not just a tiny nose number. Keep a difference
// in value and pattern as well as hue for overcast light / small airframes.
type Scheme=[base:string,red:string,shadow:string,primer:string,band:string,signal:string,ice:string]
const schemes:Record<Airframe,Scheme>={
  falcon:['#9ea6ab','#aa9f97','#505d68','#d6d9d5','#23384c','#ef8044','#e8eadf'],
  wisp:  ['#afc0c2','#bfb5a9','#587783','#e2ede8','#124a58','#31ccb9','#e9f4ed'],
  volt:  ['#454e5b','#59494c','#1c2939','#8b9195','#172234','#ffb739','#eee3c7'],
  orca:  ['#84948e','#99887a','#405951','#d4d7bf','#1b3838','#abd379','#e1e6d2'],
  raven: ['#4b5770','#635565','#242e46','#acbad0','#18223f','#b59aff','#dae0f4']
}
export function livery(id:Airframe,team:number):Paint{
  const [base,red,shadow,primer,band,signal,ice]=schemes[id]
  const unique=preset(team),image=imagePaint(team)
  if(unique)return unique.colors
  const art=id==='raven'&&ravenPrint(image?.ravenArtId)
  if(art)return {base:art.base,shadow,primer,band:art.band,signal:art.signal,ice}
  if(image)return {base:image.mode==='sheet'?image.ink:base,shadow,primer,band,signal,ice}
  const owner=ownerOf(id,team)
  if(owner==='voyager'){
    const [base,band,signal]=crew[owner].paint
    return {base,shadow:'#e4eaf0',primer:'#e6ebf0',band,signal,ice:'#ffffff',lower:'#2c3445'}
  }
  if(owner){
    const [base,band,signal]=crew[owner].paint
    return {base,shadow:band,primer,band,signal,ice:'#ecf1e9'}
  }
  return team?{base:red,shadow:'#63434a',primer,band:'#552635',signal:'#ff6043',ice:'#ffebcc'}:
    {base,shadow,primer,band,signal,ice}
}

export function serial(id:Airframe,team:number){
  const owner=ownerOf(id,team)
  return owner?tailNumber(owner):(team===1?'82':'51')+['wisp','orca','volt','falcon','raven'].indexOf(id)
}

// A cut stencil for each aircraft. Centred at (0,0), with room for a
// different registration on the wings and on both outside fin faces.
export function insignia(g:CanvasRenderingContext2D,id:Airframe,ink:string,spot:string,team=0){
  function cut(points:Point[],tone=ink){
    g.fillStyle=tone;g.beginPath()
    points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))
    g.closePath();g.fill()
  }
  const owner=ownerOf(id,team)
  if(owner)return drawBadge(owner,cut,spot)
  if(id==='volt'){
    cut([[-13,-7],[6,-18],[0,-4],[12,-7],[-10,17],[-4,2],[-12,5]])
    cut([[1,10],[17,-7],[8,9]],spot)
  }else if(id==='raven'){
    cut([[-13,12],[-7,-5],[1,-11],[18,-16],[11,-5],[-3,2],[5,-5],[-5,0]])
    cut([[-10,14],[-3,5],[12,-2],[7,5]])
    cut([[-5,15],[5,9],[1,15]],spot)
  }else for(const s of [-1,1]){
    g.save();g.scale(s,1)
    if(id==='falcon'){
      cut([[1,-1],[21,-12],[13,-1],[2,6]])
      cut([[1,8],[11,2],[1,15]])
      cut([[0,-10],[5,-7],[0,-4]],spot)
    }else if(id==='wisp'){
      cut([[3,-4],[11,-13],[18,-10],[12,-4],[3,0]])
      cut([[3,2],[11,-1],[14,6],[10,8]])
      cut([[0,-10],[2,3],[0,16]],spot)
    }else{
      cut([[0,-5],[9,-11],[19,-10],[8,0],[0,11]])
      cut([[2,11],[11,2],[18,3],[9,10]],spot)
    }
    g.restore()
  }
}

// Draw in (span fraction, chord fraction). The actual swept outline remaps
// the art; it can flow from fixed wing to movable panel without extra meshes.
export function wingFlash(id:Airframe,paint:Paint,project:(s:number,t:number)=>Point,
  field:(shape:Point[],colour:string,roughness:number)=>void){
  const {band,ice,signal}=paint
  function cut(ink:string,points:Point[],gloss=146){
    field(points.map(([s,t])=>project(s,t)),ink,gloss)
  }
  if(id==='falcon'){
    // The broken arrow is pitched inboard; the last copper mark crosses
    // the hinge and remains visible in the shallow chase view.
    cut(band+'d8',[[.46,.094],[.8,.065],[.985,.041],[.985,1],[.823,1],[.867,.62],[.791,.249]])
    cut(ice+'c8',[[.55,.122],[.797,.149],[.913,.64],[.867,1],[.844,1],[.891,.625],[.79,.184]])
    cut(signal,[[.826,.126],[.967,.107],[.966,.301],[.89,.301],[.938,.647],[.888,1],[.875,1],[.924,.645]],122)
  }else if(id==='wisp'){
    cut(band+'e2',[[.41,.087],[.801,.073],[.985,.028],[.985,1],[.835,1],[.893,.356],[.75,.24]])
    cut(signal,[[.527,.113],[.805,.107],[.941,.364],[.892,1],[.857,1],[.912,.357],[.768,.181]],121)
    cut(band+'ef',[[.666,.996],[.784,.54],[.758,1]])
    cut(ice,[[.933,.137],[.978,.113],[.977,.185],[.949,.207]])
  }else if(id==='volt'&&paint.lower){
    cut(band+'f0',[[.24,.0],[.985,.0],[.985,.072],[.26,.048]],176)
    cut(band+'f2',[[.875,.055],[.985,.045],[.985,1],[.905,1]],172)
    cut(signal,[[.39,.115],[.825,.25],[.825,.305],[.415,.162]],116)
    cut(signal,[[.835,.082],[.866,.082],[.895,1],[.864,1]],116)
  }else if(id==='volt'){
    cut(band+'e9',[[.355,.095],[.703,.071],[.972,.067],[.968,1],[.815,1],[.729,.683],[.779,.607]])
    cut(signal,[[.398,.125],[.804,.29],[.746,.287],[.965,.816],[.965,.99],[.622,.228],[.697,.218]],120)
    cut(ice+'cf',[[.412,.157],[.58,.216],[.787,.808],[.765,.79],[.554,.238]])
  }else if(id==='orca'){
    cut(band+'e5',[[.48,.088],[.757,.076],[.967,.047],[.967,1],[.786,1],[.759,.22]])
    cut(ice+'e7',[[.737,.03],[.817,.022],[.884,1],[.812,1]])
    cut(signal,[[.836,.031],[.875,.032],[.934,1],[.897,1]],124)
    cut(ice+'a4',[[.39,.936],[.677,.835],[.774,.96],[.71,.988],[.661,.928]])
  }else{
    cut(band+'f4',[[.389,.101],[.665,.061],[.983,0],[.983,1],[.721,1],[.884,.363]])
    cut(ice+'e0',[[.504,.155],[.94,.037],[.753,.244]])
    cut(signal,[[.893,.223],[.979,.134],[.787,.996],[.704,.996]],120)
    cut(ice+'d4',[[.812,.543],[.674,1],[.611,1]])
    cut(signal+'b8',[[.635,.713],[.583,1],[.536,1]],130)
  }
}
