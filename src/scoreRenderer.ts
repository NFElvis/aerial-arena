// A small offline orchestra for the three original arrangements. Sample a
// voice once per pitch, then perform note lengths, accents and positioning
// into a circular stereo tape. There are no recorded or downloaded samples.
import {noiseStream,joinLoop,sin,sine} from './audioDsp.ts'
import {tracks,scoreRate as rate,secondsPerBar,type Track} from './score.ts'

type Voice='strings'|'horn'|'bow'|'keys'|'pluck'|'bass'|'lead'|'sub'|'bell'
type Drum='frame'|'kick'|'snare'|'rim'|'tom'|'hat'|'swell'|'wash'
type Theme=readonly (readonly [number,number,number])[]
// Bass, then four voiced chord tones. Keep the middle voices clear of UI cues.
type Chord=readonly [number,number,number,number,number]
const harmony:Record<string,Chord>={
  Dm:[38,50,57,65,69], Bb:[34,53,58,62,69], F:[41,53,57,60,67],
  C:[36,48,55,62,64], Gm:[31,50,58,62,67], A:[33,52,57,61,64],
  Am:[33,52,57,60,64], Eb:[39,51,58,62,67], F6:[41,53,57,62,65],
  G9:[31,50,57,62,70], Cs:[37,49,56,61,65], E:[40,52,56,59,66],
  Fs:[30,54,57,61,68], D:[38,50,57,61,66], Ba:[35,50,54,59,66],
  Aa:[33,52,57,61,64], CsM:[37,49,56,61,64]
}
const charts={
  break:[
    'Dm Bb F C Dm Gm Bb A','F C Am Bb Dm Bb Gm A',
    'Dm C Bb F Gm Dm Bb A','Dm Bb F C Gm Bb C A'
  ],
  horizon:[
    'Bb F6 Gm Eb Dm F6','Bb F6 G9 Eb Dm Gm','Eb Bb F6 Dm Gm F6',
    'Gm Dm Eb F6 Bb F6','Eb Bb Gm Dm Eb F6','Bb Dm G9 F6 Eb F6'
  ],
  pulse:[
    'Fs D Aa E Fs D Ba Cs','Fs E D Ba Fs Aa E Cs',
    'D E Fs CsM D E Ba Cs','Fs D Aa E Fs Ba D Cs','Fs D E CsM Ba D E Cs'
  ]
}
// Each scored phrase is independent of its orchestration. Values are
// [start, MIDI note, length]. Rests and anticipations are intentional.
const breakTheme:Theme[]=[
  [[0,69,2.6],[3,72,.8],[4,74,2.6],[7,76,1]],
  [[0,77,4.7],[5,74,1.2],[6.5,72,1.3]],
  [[0,69,2],[2,67,1],[3,69,2.8],[6,72,1.8]],
  [[0,67,3.4],[4,64,1.5],[6,67,1.4]],
  [[0,65,2.5],[3,69,.85],[4,72,1.5],[6,74,1.7]],
  [[0,70,3.8],[4,67,2.1],[6.5,70,1.5]],
  [[0,74,2],[2,77,1.75],[4,79,1.5],[6,77,2]],
  [[0,76,4.6],[5,73,1.5],[7,69,.85]]
]
const tideTheme:Theme[]=[
  [[0,74,2.6],[3,72,.9],[4,69,1.7]],[[0,65,3.3],[4,67,1.7]],
  [[0,70,3.6],[4,69,1.8]],[[0,67,4.8],[5,65,.8]],
  [[0,62,2.6],[3,65,1.6],[5,69,1]],[[0,67,4.7]],
  [[0,70,1.8],[2,74,.9],[3,77,2.7]],[[0,76,2.4],[3,72,2.6]],
  [[0,69,2.3],[3,67,1],[4,62,1.8]],[[0,63,2.6],[3,67,2.8]],
  [[0,65,2.6],[3,69,1.8],[5,72,.9]],[[0,70,4.75]]
]
const pulseTheme:Theme[]=[
  [[0,66,1.5],[1.5,69,.8],[3,73,1.7],[6,68,.8],[7,69,.9]],
  [[0,66,3.5],[4,62,1.6],[6,64,1.4]],
  [[0,64,1.5],[1.5,69,.75],[3,73,1.6],[5,76,1.4],[7,73,.8]],
  [[0,71,2.75],[3,68,1],[4,64,2.6]],
  [[0,73,1.5],[1.5,76,.9],[3,78,2.5],[6,76,1.7]],
  [[0,73,3.7],[4,69,1.5],[6,66,1.4]],
  [[0,66,1.6],[2,69,.8],[3,71,2.7],[6,69,1.8]],
  [[0,68,3],[4,65,1.5],[6,61,1.5]]
]

const texture=()=>noiseStream(0x49524953)
// Sum once per waveform rather than once per sample. Relative partials
// give the bowed voices a rosiny upper range and the brass a softer edge.
function table(partials:number[]){
  const wave=Float32Array.from(sine,(_,i)=>partials.reduce((v,k,j)=>v+k*sine[i*(j+1)&4095],0))
  return (p:number)=>wave[Math.floor(p*4096)&4095]
}
const silk=table([.8,.51,.32,.22,.11,.14,.108,.092,.057,.059,.04,.024,.015])
const brass=table([.79,.54,.33,.29,.22,.126,.078,.036,.03,.016])
const saw=table([.9,.34,.124,.21,.14,.047,.09,.048,.029,.047,.028,.012])
function pitched(voice:Voice,midi:number){
  const f=440*2**((midi-69)/12),length={
    strings:3.65,horn:2.25,bow:.5,keys:3.15,pluck:.6,bass:1.3,lead:1.9,sub:2.4,bell:2.6
  }[voice]
  const a=new Float32Array(Math.ceil(length*rate)),noise=texture()
  let breath=0,body=0
  for(let i=0;i<a.length;i++){
    const t=i/rate,p=t*f,vibrato=sin(4.7*t)*Math.min(t,.34)*.07
    switch(voice){
      case 'strings': {
        breath+=(noise()-breath)*.39
        const q=p+vibrato,bend=.04*sin(5.3*t+.35)
        const section=.35*silk(q)+.29*silk(.9947*p+bend-.12)+.27*silk(1.0059*p-.74*bend+.1)
        a[i]=(section+.069*breath+.124*sin(2*q+.35))*Math.min(1,t*6.5)*(.81+.17*sin(t*.42)+.094*sin(t*.71))
        break
      }
      case 'horn': {
        const q=p+vibrato-.068*(1-Math.exp(-t*38))-.024*sin(t*3.1)
        const open=Math.min(1,t*6.5)*(.76+.24*sin(t*1.31))
        const section=.46*brass(q)+.36*brass(p*.9961+.09*sin(t*3.9+.21))+.21*brass(p*1.0039-.14)
        a[i]=Math.min(1,t*19)*(.53*sin(q)+.19*sin(q*2)+open*section)*(.84+.16*sin(.91*t))
        break
      }
      case 'bow':
        breath+=(noise()-breath)*.42
        a[i]=Math.min(1,t*67)*Math.exp(-t*8)*(.82*silk(p)+.39*silk(p*.992+.09)+.18*breath*Math.exp(-t*14))
        break
      case 'keys': {
        // Hammer, double strings, and the resonating plate. The high partials
        // fall away sooner than the fundamentals, especially in the treble.
        const key=t*(.83+f*.00059),piano=.63*sin(p)+.31*sin(p*1.0025)+.22*sin(p*.9987+.073)
        const wire=.39*sin(p*2.001)*Math.exp(-key*1.23)+.15*sin(p*3.005)*Math.exp(-key*2.2)+
          .11*sin(p*4.009)*Math.exp(-key*5)+.068*sin(p*5.018)*Math.exp(-key*9)
        body+=(noise()-body)*.65
        a[i]=Math.min(1,t*300)*Math.exp(-key*1.24)*(piano+wire+.097*body*Math.exp(-t*117))
        break
      }
      case 'bell':
        a[i]=Math.min(1,t*48)*Math.exp(-t*1.8)*
          (sin(p+.06*Math.exp(-t*3.3)*sin(p*2.006))+.2*sin(p*2.013)+.12*sin(p*4.04)*Math.exp(-t*3))
        break
      case 'pluck':
        a[i]=Math.min(1,t*330)*Math.exp(-t*10)*
          (sin(p+.18*sin(p*2)*Math.exp(-t*13))+.28*sin(p*2.002)+.21*sin(p*3.01))
        break
      case 'lead': {
        const q=p+vibrato+.046*sin(t*6)*Math.exp(-9*t)
        const edge=.59*saw(q)+.44*saw(q*.992+.11)+.46*saw(q*1.008-.13)
        body+=(edge-body)*(.33+.55*Math.exp(-t*9))
        a[i]=Math.min(1,t*109)*(.68+.32*Math.exp(-4*t))*(Math.tanh(body*1.76)+.18*sin(q*2)+.14*sin(q*3))
        break
      }
      case 'bass': {
        const rasp=saw(p+.21*sin(p*1.003)*Math.exp(-t*4))+.52*saw(p*1.008-.07)-.42*saw(3*p+.14)
        a[i]=Math.min(1,t*226)*(.71+.29*Math.exp(-t*9))*
          (.74*sin(p)+.51*Math.tanh(rasp*1.23)+.17*sin(p*2)+.24*sin(p*3))
        break
      }
      case 'sub':
        a[i]=Math.min(1,t*20)*Math.exp(-t*.42)*(sin(p)+.33*sin(p*2)+.13*sin(p*3))
    }
  }
  return a
}
function drum(voice:Drum){
  const length={kick:.53,tom:.74,frame:1.02,snare:.4,rim:.22,hat:.11,swell:1.55,wash:2.3}[voice]
  const a=new Float32Array(Math.ceil(length*rate)),noise=texture()
  let top=0,mid=0,low=0
  for(let i=0;i<a.length;i++){
    const t=i/rate,n=noise()
    top+=.69*(n-top);mid+=.32*(n-mid);low+=.075*(n-low)
    const bright=n-top,air=top-low
    switch(voice){
      case 'kick':
        a[i]=(sin(49*t+2.73*(1-Math.exp(-53*t)))+.14*sin(97*t))*Math.exp(-t*10)+
          .36*bright*Math.exp(-t*146);break
      case 'frame': {
        const membrane=58*t+1.12*(1-Math.exp(-52*t))
        a[i]=(.7*sin(membrane)+.47*sin(1.52*membrane)+.25*sin(2.12*membrane))*
          Math.exp(-t*5.1)+.27*sin(189*t)*Math.exp(-t*12)+1.29*(mid-low)*Math.exp(-t*24)
        break
      }
      case 'tom':
        a[i]=(.7*sin(75*t+1.6*(1-Math.exp(-26*t)))+.44*sin(112*t+.28)+.14*sin(174*t))*
          Math.exp(-t*6.9)+.7*air*Math.exp(-t*42);break
      case 'snare':
        a[i]=(.72*sin(179*t+.74*(1-Math.exp(-24*t)))+.42*sin(294*t))*Math.exp(-t*23)+
          air*Math.exp(-t*13)+.53*bright*Math.exp(-t*10);break
      case 'rim':a[i]=(.5*sin(476*t)+.27*sin(811*t)+.63*bright)*Math.exp(-t*37);break
      case 'hat':a[i]=2.3*bright*Math.exp(-t*42);break
      case 'swell':a[i]=(mid-low+bright*.43)*(t/length)**2;break
      case 'wash':a[i]=(.38*air+1.55*bright)*Math.exp(-t*2.25);break
    }
    // Even a single non-zero first sample is audible at the loop boundary.
    a[i]*=Math.min(1,t*(voice==='wash'?217:990))
  }
  return a
}

// Orthogonal four-line room with high-frequency damping. Prime-length
// lines decorrelate the strings without cancelling their low end in mono.
// Pre-roll the last two seconds to fill all tails ahead of the downbeat.
function room(id:Track,L:Float32Array,R:Float32Array,unit:number){
  const n=L.length,left=L.slice(),right=R.slice(),delay=Math.round(unit*1.5*rate)
  const [a,b,c,d]=[809,1031,1373,1553].map(size=>new Float32Array(size))
  const echo=id==='horizon'?.182:id==='pulse'?.142:.055
  const spread=id==='pulse'?.142:id==='horizon'?.195:.176
  const decay=id==='pulse'?.49:id==='horizon'?.77:.723
  let x=0,y=0,z=0,w=0,bass=0,power=0
  for(let i=-2*rate;i<n;i++){
    const k=(i+n)%n
    const ia=(i+2*rate)%a.length,ib=(i+2*rate)%b.length,ic=(i+2*rate)%c.length,di=(i+2*rate)%d.length
    x+=.57*(a[ia]-x);y+=.57*(b[ib]-y);z+=.57*(c[ic]-z);w+=.57*(d[di]-w)
    const mid=.5*(left[k]+right[k]),side=(left[k]-right[k])*.75
    bass+=.041*(mid-bass)
    const input=mid-bass
    a[ia]=input+.5*decay*(x+y+z+w)
    b[ib]=input+side+.5*decay*(x-y+z-w)
    c[ic]=-input+.5*decay*(x+y-z-w)
    d[di]=input-side+.5*decay*(x-y-z+w)
    if(i<0)continue
    const first=(i+n-delay)%n,next=(i+n-2*delay)%n
    const l=mid+side+spread*(x-z)+echo*(right[first]+.43*left[next])
    const r=mid-side+spread*(y+w)+echo*(left[first]+.43*right[next])
    L[i]=l;R[i]=r;power+=l*l+r*r
  }
  const gain=.157/Math.sqrt(power/(n*2))
  for(const channel of [L,R]){
    for(let i=0;i<n;i++)channel[i]=.79*Math.tanh(channel[i]*gain/.79)
    joinLoop(channel,rate)
  }
}
export function renderScore(id:Track){
  const track=tracks[id],length=Math.round(secondsPerBar(id)*track.bars*rate)
  const L=new Float32Array(length),R=new Float32Array(length)
  const samples=new Map<string,Float32Array>(),noise=texture()
  const unit=30/track.bpm
  // A short sidechain swell lets each downbeat clear the electronic bass.
  const pump=id==='pulse'?Float32Array.from({length:Math.round(unit*2*rate)},(_,i)=>
    .42+.58*Math.min(1,i/(.171*rate))):null
  const phrase=charts[id].flatMap(line=>line.split(' '))
  // Pan laws and release lengths are applied per note. Write the natural
  // releases back into the loop head; no fade to silence at the bar line.
  function place(a:Float32Array,start:number,seconds:number,vol:number,pan:number,release:number,tonal=false){
    const n=Math.min(a.length,Math.round(seconds*rate)),tail=Math.min(n*.8,rate*release)
    const l=vol*Math.sqrt(1-pan),r=vol*Math.sqrt(1+pan)
    let k=(Math.round(start*rate)+length)%length
    for(let i=0;i<n;i++){
      const v=a[i]*Math.min(1,(n-i)/tail)*(tonal&&pump?pump[k%pump.length]:1)
      L[k]+=v*l;R[k]+=v*r
      if(++k===length)k=0
    }
  }
  for(let bar=0;bar<track.bars;bar++){
    const base=bar*secondsPerBar(id),chord=harmony[phrase[bar]],root=chord[0]
    const play=(v:Voice,n:number,at:number,len:number,amp:number,pan=0)=>{
      const key=v+n
      let wave=samples.get(key)
      if(!wave){wave=pitched(v,n);samples.set(key,wave)}
      const release=v==='strings'?.58:v==='keys'||v==='bell'?.35:v==='horn'||v==='lead'?.116:.028
      place(wave,base+unit*at,len*unit+release,amp*(1+noise()*.028),pan,release,true)
    }
    const hit=(v:Drum,at:number,amp:number,pan=0)=>{
      let wave=samples.get(v)
      if(!wave){wave=drum(v);samples.set(v,wave)}
      const len=wave.length/rate
      place(wave,base+unit*at-(v==='swell'?len:0),len,amp*(1+noise()*.033),pan,v==='swell'?.076:.015)
    }
    const pad=(level:number)=>{
      for(let j=1;j<=4;j++)play('strings',chord[j],-.19+.022*j,2*track.beats+.19,level,[0,-.36,.41,-.65,.59][j])
    }
    if(id==='break'){
      const section=bar>>3,i=bar%8,quiet=section===2,peak=section===3
      pad(quiet?.085:peak?.154:.126)
      const groove=quiet&&i<4?[0,4]:[0,1,1.5,3,4,5.5,6,7]
      for(const at of groove){
        const accented=at%4===0||at===3
        play('bow',at===3||at===7?chord[2]:root+12,at,accented?1.23:.81,accented?.24:.145,-.3)
        if(accented||peak)play('bow',chord[at===4?3:2],at+.035,.94,peak?.157:.105,.41)
      }
      play('sub',root,0,3.85,.21)
      play('sub',root,4,3.32,.172)
      if(peak||section===0){
        // Low horn answers, then high sustained violins at the reprise.
        play('horn',chord[1],0,3.33,.14,-.22)
        play('horn',chord[2],4,3.01,.118,.18)
        if(peak)play('strings',chord[3]+12,.04,7.41,.094,-.48)
      }
      for(const [at,n,len] of breakTheme[i]){
        if(section===1){
          const note=chord[at===0?3:at>=4?4:2]
          play('horn',note,at,len,.157,.12)
          play('strings',note+12,at-.13,len+.14,.108,-.35)
        }else if(quiet){
          play('keys',chord[at>=4?4:3]+(i%2===0?12:0),at,len+.85,.142,.22)
        }else{
          play('horn',n-12,at,len,.185,.12)
          play('strings',n,at-.13,len+.14,peak?.201:.158,-.15)
          if(peak)play('horn',n,at+.034,len,.087,-.23)
        }
      }
      if(!quiet||i>=4){
        // Staggered low frames and antiphonal toms instead of a dance backbeat.
        for(const at of i%2?[0,3,5.5]:[0,3,4,7]){
          hit('frame',at,at===0?.461:.307,.08)
          hit('tom',at+.08,at===0?.219:.147,-.29)
        }
        for(const at of [2,6]){
          hit('snare',at-.092,.069,-.43)
          hit('snare',at+.007,.141,.24)
          hit('tom',at+.06,.196,.33)
        }
        if(peak||section===1)for(const at of [1.5,3.5,5,7.5])hit('rim',at,.093,-.32)
      }
      if(i===3||i===7)for(const [j,at] of [5.5,6.5,7,7.5].entries())hit('tom',at,.236+j*.046,.51-j*.33)
      if(i===0){hit('wash',0,.13,.23);hit('swell',0,.318,-.34)}
    }else if(id==='horizon'){
      const section=Math.floor(bar/6),i=bar%6
      pad(.071)
      play('sub',root,0,5.68,.186)
      for(const [j,k] of [1,2,3,4,3,2].entries()){
        if(j===4&&section===0)continue
        play('keys',chord[k],j+.032*noise(),3.33,j===0?.19:.098,j%2?.41:-.44)
      }
      if(section===2||section===4){
        play('horn',chord[3],0,4.9,.114,-.07)
        play('bell',chord[2]+12,0,2.4,.105,.33)
        play('bell',chord[4]+12,3,2.92,.078,-.31)
      }else{
        for(const [at,n,len] of tideTheme[i+(section===1||section===5?6:0)]){
          const note=section===3?chord[at<3?3:4]:n
          play('keys',note,at,len+1.6,.219,.09)
          if(section===1||section===5)play('bell',note+12,at+.035,len+.4,.054,-.26)
        }
      }
      if(section!==0&&section!==3){
        hit('frame',0,.186)
        if(i%2===1)hit('tom',4.5,.134,-.2)
        hit('rim',3,.134,.16)
        for(const at of [1,2,4,5])hit('hat',at+.08,.043,-.32)
      }
      if(!i){hit('wash',0,.059,.26);hit('swell',0,.125,-.31)}
    }else{
      const section=bar>>3,i=bar%8,breakdown=section===2
      pad(breakdown?.09:.063)
      for(const at of breakdown?[0,3,4,6]:[0,1,1.5,3,4,5,5.5,7]){
        play('bass',root+(at%4===1.5?12:0),at,at%4===0?1.09:.63,at%4===0?.423:.318)
      }
      for(const [j,k] of [1,2,3,2,4,2,3,4].entries()){
        const at=j+(j%2?.048:0)
        play('pluck',chord[k]+(section===4&&j>=4?12:0),at,.87,.119,j%2?.59:-.59)
        if(!breakdown&&j%2===0)play('pluck',chord[3]+12,at+.5,.63,.064,.31)
      }
      if(!breakdown){
        for(const [at,n,len] of pulseTheme[i]){
          const note=section===1||section===4?chord[at>=4?3:4]:n
          play('lead',note,at,len,.207,.08)
          if(i===1||i===3||i===5)play('pluck',note+12,at+1.51,1.16,.122,-.58)
          if(section===3)play('lead',note-12,at+.027,len,.147,-.41)
        }
        for(const at of i===7?[0,2,3.5,4,7]:[0,2,4,6])hit('kick',at,.56)
        for(const at of [2,6]){
          hit('snare',at,.306,.11);hit('rim',at+.066,.176,-.26)
          if(section>1)hit('snare',at+.101,.114,-.44)
        }
        if(i%2)hit('snare',5.52,.093,.53)
        for(let j=0;j<16;j++)hit('hat',j*.5+(j%2?.048:0),j%2?.057:.091,j%2?.34:-.32)
      }else{
        play('bell',chord[4]+12,0,3.3,.129,.27)
        play('bell',chord[3]+12,4,3.1,.104,-.32)
        hit('kick',0,.42);hit('snare',4,.217)
      }
      if(section===3||section===4){
        play('strings',chord[4]+12,0,6.6,.081,.51)
        for(const at of [1,3,5,7])hit('wash',at,.027,-.53)
      }
      if(i===7)for(const [k,at] of [4.5,5.5,6.5,7,7.5].entries())hit('tom',at,.216+.036*k,.46-k*.23)
      if(!i){hit('swell',0,.47,-.32);hit('wash',0,.16,.21)}
    }
  }
  room(id,L,R,unit)
  return {left:L,right:R,rate}
}
