import {script} from '../r15b-lab.mjs'
import {formation} from './lineup.mjs'

// The practice and organizer paths use identical public pilot programs.
// No invited source, private opponent or tournament seed belongs here.
export async function candidates(){
 const single=await script('straight'),ridge=await script('ridge'),counter=await script('hook')
 const light='wisp:classic:MMMMSSLB',hunter='wisp:classic:PPDDSSFF:twin'
 const team=(entry,kits,p1,p2=p1)=>({maps:{},default:{entry,kits,pilots:['lead','wing']},sources:{lead:p1,wing:p2}})
 return {
   R:team('cruise',['falcon:classic:MMMMSSLB','falcon:classic:MMMMSSLB'],single),
   S:team('cruise',['raven:classic:MMMMSSLB','raven:classic:MMMMSSLB'],single),
   T:team('mask',[light,light],ridge),
   V:team('cover',[light,hunter],ridge,await script('press')),
   W:team('trail',[light,light],counter),
   X:team('mask',[hunter,light],await script('press'),ridge),
   Y:team('trail',[light,light],ridge,single),
   Z:formation('K'),
   '1':team('trail',[light,'raven:classic:MMMMSSLB'],ridge,single),
   '2':team('trail',[light,'volt:classic:MMMMSSLB'],ridge,single)
 }
}

export async function practiceOpponents(){
 const options=await candidates()
 function pack(id,label,style){
   const {default:plan,sources}=options[id]
   return {label,style,plan,sources}
 }
 return {
   regular:pack('R','直追 · 中等','双机独立追击，基础攻防'),
   ridge:pack('1','越岭组 · 强','飞萤和逆翎，前后梯次与分层追射'),
   pass:pack('Z','掠阵组 · 强','双飞萤，两翼展开，交叉攻击与拉开再进')
 }
}
