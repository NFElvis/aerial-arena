import {crew,opponents,isOpponent,type Opponent} from './challengers.ts'
import type {Airframe} from './fleet.ts'

// Parked workers and in-flight meshes both index their existing texture cache
// by a paint number. 0 and 1 remain the original blue and red finishes.
export function paintNumber(pilot:string,seat=0){
  return isOpponent(pilot)?opponents.indexOf(pilot)+2:seat
}
export function ownerOf(jet:Airframe,number:number){
  const id=opponents[number-2]
  return id && crew[id].jet===jet ? id : undefined
}
export const tailNumber=(id:Opponent)=>id==='voyager'?'77':'9'+String(opponents.indexOf(id)+1).padStart(2,'0')

type Point=[number,number]
type Crest=[ink:Point[][],accent:Point[][]]
// The same cuts appear on the wing, fin and roster. No image downloads or
// extra draw calls. Keep the negative spaces open at a 24 px display size.
const crests:Record<Opponent,Crest>={
  gull:[[[[-18,-7],[-5,-6],[0,-1],[5,-6],[18,-7],[8,-1],[0,9],[-8,-1]]],
    [[[-10,9],[0,13],[10,9],[0,16]],[[-4,-10],[0,-15],[4,-10],[0,-6]]]],
  wick:[[[[-3,-17],[9,-5],[12,3],[9,9],[4,13],[6,3],[2,-5]],
    [[-7,-10],[-4,-1],[-6,7],[-2,14],[-11,8],[-13,1]]],
    [[[0,-2],[4,6],[1,17],[-3,8]]]],
  post:[[[[-17,-8],[-12,-10],[0,0],[12,-10],[17,-8],[0,8]],
    [[-17,-2],[0,11],[17,-2],[11,10],[0,15],[-11,10]]],
    [[[-7,-11],[0,-15],[7,-11],[0,-4]]]],
  bell:[[[[-15,7],[-10,0],[-8,-9],[-3,-13],[-3,1],[1,7]],
    [[3,-13],[9,-8],[11,1],[16,7],[6,7],[2,1]]],
    [[[-11,10],[11,10],[0,16]],[[-2,-16],[2,-16],[0,-3]]]],
  shear:[[[[-16,14],[-4,-6],[14,-16],[6,-5]],
    [[-5,10],[16,-11],[8,5],[-7,15]]],
    [[[-17,-8],[-5,-3],[-10,3]],[[11,7],[17,12],[6,10]]]],
  needle:[[[[-16,1],[-6,-10],[-6,-4],[-10,1],[-6,6],[-6,12]],
    [[16,1],[6,-10],[6,-4],[10,1],[6,6],[6,12]]],
    [[[0,-18],[4,6],[0,17],[-4,6]]]],
  echo:[[[[-4,-6],[-8,0],[-4,6],[-7,10],[-13,0],[-7,-10]],
    [[4,-6],[8,0],[4,6],[7,10],[13,0],[7,-10]]],
    [[[0,-7],[4,0],[0,7],[-4,0]],[[-16,-10],[-14,-6],[-17,0],[-14,6],[-16,10],[-21,0]],
    [[16,-10],[14,-6],[17,0],[14,6],[16,10],[21,0]]]],
  yaozi:[[[[-19,-11],[-4,-6],[0,0],[4,-6],[19,-11],[11,2],[0,9],[-11,2]]],
    [[[-4,-10],[0,-16],[4,-10],[0,-3]],[[-5,10],[0,13],[5,10],[0,19]]]],
  forge:[[[[-16,-13],[-6,-6],[-2,13],[-9,6]],[[16,-13],[6,-6],[2,13],[9,6]]],
    [[[0,-15],[4,-10],[0,5],[-4,-10]],[[-5,14],[0,10],[5,14],[0,17]]]],
  voyager:[[
    [[-14,-11],[-10,-11],[-8,-1],[-1,6],[10,9],[13,12],[6,14],[-5,10],[-13,1],[-15,-7]],
    [[-10,-9],[-8,-10],[6,-7],[5,-5]],
    [[9,10],[10,8],[7,-5],[5,-6]],
    [[-9,7],[-6,10],[-12,17],[-15,14]]],
    [[[6,-15],[8,-8],[15,-6],[8,-4],[6,3],[4,-4],[-3,-6],[4,-8]],
    [[11,-17],[19,-19],[17,-11],[14,-14],[15,-16],[13,-15]]]]
}
export function badge(id:Opponent) {
  const layers=crests[id].map((paths,i)=>'<path fill="'+(i?crew[id].paint[2]:'currentColor')+
    '" d="'+paths.map(p=>'M'+p.join('L')+'Z').join('')+'"/>')
  return '<svg aria-hidden="true" viewBox="-22 -21 44 42">'+layers.join('')+'</svg>'
}
export function drawBadge(id:Opponent,cut:(points:Point[],color?:string)=>void,spot:string){
  for(const path of crests[id][0])cut(path)
  for(const path of crests[id][1])cut(path,spot)
}

export function recognition(g:CanvasRenderingContext2D,id:Opponent,side:number,project:(s:number,t:number)=>Point){
  const [,dark,signal]=crew[id].paint
  function stroke(ink:string,p:Point[]){
    g.beginPath()
    for(const [i,[s,t]] of p.entries()){
      const [x,y]=project(s,t)
      if(i)g.lineTo(x,y)
      else g.moveTo(x,y)
    }
    g.fillStyle=ink;g.closePath();g.fill()
  }
  const band=(s:number,w:number,rake:number,color:string=signal)=>
    stroke(color,[[s,.09],[s+w,.09],[s+w+rake,.98],[s+rake,.98]])
  switch(id){
    case 'gull':
      band(.785,.028,.078);band(.821,.057,.079);break
    case 'wick':
      for(let i=0;i<4;i++)for(let j=0;j<5;j++)if((i+j)%2===0){
        const s=.776+i*.047,t=.12+j*.17
        stroke(signal,[[s,t],[s+.047,t],[s+.047,t+.17],[s,t+.17]])
      }
      break
    case 'post':
      stroke(signal,[[.42,.12],[.52,.12],[.85,.66],[.951,.26],[.976,.28],[.88,.94]]);break
    case 'bell':
      band(.73,.054,.06);band(.812,.086,.06,dark);band(.905,.04,.035)
      stroke(signal,[[.32,.78],[.805,.92],[.82,.99],[.35,.9]]);break
    case 'shear':
      stroke(side>0?signal:'#ab244d',[[.64,.99],[.926,.06],[.979,.06],[.85,.99]])
      band(.777,.022,-.19);break
    case 'needle':
      stroke(signal,[[.39,.92],[.911,.097],[.837,.51]]);band(.932,.018,0);break
    case 'echo':
      for(const p of [.714,.801,.888])band(p,.034,.043);break
    case 'yaozi':
      stroke(signal,[[.32,.15],[.89,.85],[.95,.82],[.91,.72],[.44,.15]])
      band(.806,.07,.104);band(.754,.021,.104);break
    case 'forge':
      band(.826,.054,-.157);band(.928,.044,-.161)
      stroke(signal,[[.38,.87],[.642,.73],[.617,.92]]);break
    case 'voyager':
      band(.798,.014,.024)
      break
  }
}
