import {create,step,bot,sense,HZ,BRAIN} from '../src/core.ts'
for(const a of ['rookie','hunter','ace']){
for(const b of ['rookie','hunter','ace']){
let stat=[0,0,0],k=0,hits=[0,0],reasons={}
for(let j=0; j<16; j++){
const s=create(false,j)
let input
while(s.winner===null){
if(s.tick%BRAIN===0)input=[bot(sense(s,0),a),bot(sense(s,1),b)]
step(s,input)
}
stat[s.winner]++;k+=s.tick;hits[0]+=s.p[0].hits;hits[1]+=s.p[1].hits;reasons[s.reason]=(reasons[s.reason]??0)+1
}
console.log(a,b,stat,Math.round(k/HZ/16),hits,reasons)
}}
