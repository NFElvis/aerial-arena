/* @aerial-pilot
id: kestrel.meridian
callsign: 子午线隼
author: 参赛席 J
jet: wisp
gun: stream
pack: PPRRSSFF
first: swift
engine: 0.35.5
rules: arena-1v1-r7
*/
const C={gp:1.7,cr:1000,fr:600,mx:-1,so:.4,sk:2,tb:.1,cm:1.4,hm:15,ka:3,af:.15,kr:6,brk:1.05,sl:.06,vf:230,sa:620,co:60,ff:1,fl:.62,fc:7,hy:1.5,vt:180,wl:900,fire:1.05,H:22,dt:.12,wg:1.5,wd:.4,wp:14,we:.012,wm:3,flr:.32,cor:138,ml:.5,k:3.2,T1:.72,wr:4,sg:.035,nr:20,nw:7,mr:1300,ps:1,od:.21,ot:2.2,oe:0,on:4,g1:650,g2:150,rr:250,vs:4000,cw:700,wz:0,tr:.45,dz:600,ri:1000}
const GS='////...++)\'\'&%&\'%$###$&\'\'(,/0-+*---))&#%23440++*)\'&%%$$%%$###$\'\'\'*/45/+--*))($\'(98::4+((*)\'%$$$$$####\'\'(),377111.-*&%%\'(99993**)))\'&$$$$####$\'()+-378851--*&%(*+5542,)*)&\'\'&%$$$####\'(*+,-15885/*)\'&\'),,00.,)&\'&%&&&&%&$####\'\'**++-4542.)(\'(+,,-++*)(%&&\'&&&%%&$###$\'()**-/33/,+**)(-/00*(((\'&&%%\'&\'&&$####$(+,,.1333/,,.-,),/00)\'\'\'\'\'\'\'\'\'&\'&%####$$(+-./2332--/00/,*+11(\'\'(\'\'\'%&%%&%#####$$**-./01111//1221.---\'&\'\'\'\'\'&\'\'&%$$####$$\'+,.///1331/03432.(((&\'\'\'(\'\'&&$########$&++--,,1331/03332,\'$+&(\'\'\'\'\'\'\'&&%&&%$##$$\'(*))++.//-././/+\'$,\'%(((\'\'\'&\'\'\'\'\'\'$###$&\'\'(\')***//+**)))(%,)&&))(\'%\'((\'\'(\'\'$###$&\'\'\'\'\'\'+33-((&%&%&,)\'&)))(&%))))\'\'(\'###$&\'\'(&\'*-33-(((###&.)\'\'\')((%&(((\'\'\'(\'####&\'\'\'\'(+.11+\'(($##$.*\'))(((%\'&\'\'(()\'((###&((()-233/,\'&&(\'$#0,)\'((((&\'\'&\'\'(*)(+&##\'2/(*.3341,\'$%--*(4.)\'\'(((&&&&\'\'\'))((&##\'+))-.2221*(%%,-*)4.)\'\'()\'&&&&&&\'()(&\'##$*),/0/..,**\'&++*(3.)\'(((\'%&&&%\'\'\'&$%%##*-*+.//.+)*+(%&%&$/,*\'((\'\'%%\'\'\'\'--*####&,,1+143.,*()($$$$$/.)&\'\'(\'\'((\'\'\'+7+\'##$55-++1550.-,)\'%%(*(/.($\'\'\'\'(\'\'%$#$*.\'##$\'*++,26630-,*&%&(*(,,(\'\'\'\'\'\'\'#####$%%##$&*+-.366420-*&$\'(%$**(\'\'((\'\'###########%(+,355546640+&$\'\'$#*(\'&\'(\'\'&\'$#########&(*/887336630-($$$##*)(&\'\'\'\'&\'(\'########&(*/8882011.,,($$###+)(%$\'$\'\')(\'########%()-3663-..-)(\'#$###+\'%%$$%&((($########&(+-/353/,,*)&%#$###)(&&$$$\'\'((%$#######$\'+-/053/+))\'&%#####*(&%$$$\'\'%%#########$\')**//-*)&$%%######)\'$$$$$$$%%##########$\'(++()(&%$########%%$$$$$$$%%###########&)-.)&&%##########$$$$####%%############%(--)$$#########\'\'$####$$%%############$$(++\'##########$(($#$$$$%%#############$%#%%###########$\'($$$$$%%%#############%&###############%\'&&$$%%%$##############$###############$\''
const cl=(v,a,b)=>v<a?a:v>b?b:v
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const bl=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
// gun: speed, range, dps
const GUN={classic:[1560,1160,30],stream:[1560,860,85],heavy:[1140,1390,20],laser:[10800,1050,38]}
const J={falcon:[225,9.3,.17,11.6,10.5,1,2.86,0],wisp:[190.6,8.94,.255,9.98,9.03,1.35,2.64,0],volt:[235.2,9.66,.159,16.27,14.07,1.168,2.85,1.84],orca:[213.4,9.11,.131,10.79,8.29,.824,2.03,0],raven:[222,10.68,.305,11.95,11.35,1.21,3.14,.48]}
const MS={standard:[16,29,.0117,36,263,1,34],swift:[14,16,.014,30,217,1.24,24],horizon:[22,52,.0098,24,301,.65,38],nova:[12,27,.009,42,315,.75,32],twin:[15,26,.0113,32,251,.89,24],comet:[18,43,.0108,39,262,.69,56]}
let W=0,pv=null,pt=-1,acc={x:0,y:0,z:0},GA=null,trk=[],pc=0,ps=null,epack=null,lastE=null,pick=0,srch=0
const out=(m)=>typeof DBG!=='undefined'&&DBG?m(DBG):0
// ---- terrain (public height field)
const hs=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296}
const ns=(x,y)=>{const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return(hs(i,j)*(1-u)+hs(i+1,j)*u)*(1-v)+(hs(i,j+1)*(1-u)+hs(i+1,j+1)*u)*v}
function hill(i,x,z){
  const dx=(x-i[0])/i[2],dz=(z-i[1])/i[3],r2=dx*dx+dz*dz,ty=i[6]
  if(r2>1)return 0
  if(ty===4)return prof(dx,dz,i[4],i[5])
  let u=dx*2.67+i[5],v=dz*2.67+7.4,f=0,a=.49
  for(let n=0;n<6;n++){f+=a*(1-Math.abs(ns(u,v)*2-1));const t=1.65*u+1.26*v;v=1.65*v-1.26*u+8;u=t+3;a*=.49}
  const rim=.856-Math.sqrt(r2+.0017)+.288*(f-.52)
  if(ty===1){
    const e=rim-.04+.095*Math.sin(8*dx+f*6+dz),t=cl(e*3.65,0,1)
    return(.1*rim+t*t*(3-2*t)*(.82+f*.21)+.011)*i[4]
  }
  if(ty===2)return rim*(.4+f*1.4+.24*(1-Math.abs(Math.sin(dx*5.4+dz*2+f))))*i[4]
  if(ty===3){
    const r=Math.sqrt(r2)*(1.03+.24*(f-.56)),c=Math.min(1.11-r*1.32,.42+Math.max(0,r-.117)*6)
    return(c*(.86+.21*f)+.021)*i[4]
  }
  return rim*i[4]*(.26+f*1.18+.13*ns(dx*2+70,dz*2+i[5]))
}
function prof(x,z,h,e){
  const S=Math.sin,X=x+.034*S(6*z+e),Z=z+.043*Math.cos(5*x+e*1.9),a=Math.atan2(Z,X),r=Math.hypot(X,Z)
  if(r>.995)return 0
  const lip=.5+.5*Math.cos(e*4.52),fi=.023*S(19*a+e)+.011*S(32*a+e*.55)
  const u=r*(1+.119*S(3*a+e)+.077*Math.cos(5*a+e*2)+.051*S(10*a-e)+fi*Math.min(1,r*4))
  const q=cl((.67-u)*3.13,0,1),s=S(e),c=Math.cos(e),al=x*c-z*s,cr=x*s+z*c
  let cap=q*q*(3-2*q)*.84+.02
  for(let k=0;k<3;k++){
    const d=k?-1:1,ac=k===2?al+.11:cr+(k?.14:-.16),ax=k===2?cr-.42:al-d*(.37+.065*lip)
    const t=cl((1.2-ax*ax*11.5-ac*ac*(k===1?9:16)-.16*S(23*ac+e)-fi*3.3)*1.59,0,1)
    cap=Math.max(cap,t*t*(3-2*t)*((k===0?.43+.27*lip:k===1?.19+.21*(1-lip):.25+.21*lip)+.012))
  }
  return h*(cap+.108*Math.max(0,1.03-u)**2+.163*Math.max(0,.92-r))-32
}
function regions(map){
  const S=Math.sin,Q=Math.cos,L=[],ax=z=>530*S(z*.00052+.5)
  if(map==='coast')return[[-2740,-1070,2040,2800,990,3],[2530,-2300,1880,3260,1250,7],[750,-6400,2740,1500,680,20],[-4200,2610,1800,2200,820,50],[3540,2840,2350,2020,640,13],[590,5480,2650,1400,920,86],[-960,2040,510,840,260,101],[850,240,550,800,315,90],[-4680,-5450,2340,2140,1310,32],[6180,-3450,1570,1780,980,72],[-8630,900,2170,3710,1630,81],[8750,2860,2100,2930,1380,69]]
  if(map==='pillars'){
    let sd=7125
    const R=()=>((sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296),A=(x,z,w,l,h)=>L.push([x,z,w,l,h,10+80*R(),4])
    const T=[28,44,359,466,1810,166,346,192,248,1240,-104,-211,175,206,1030,-752,198,324,424,1345,-880,594,267,273,1690,-682,489,142,210,930,871,101,378,342,1570,703,-261,180,259,1150,1158,367,167,233,1090,652,1102,359,370,1220,368,1394,166,245,803,-639,1384,309,378,1450,-915,1561,184,213,1070,-307,2174,207,258,935,686,2276,253,355,1405,858,2642,247,228,775,-818,2628,328,346,1250,-668,-925,351,368,1560,-488,-1182,220,197,1060,628,-1041,392,326,1380,857,-1354,226,350,1150,-223,-1760,252,303,1160,798,-2100,340,381,1445,-970,-2243,319,393,1275,-721,-2558,224,287,797,315,-2695,238,244,995,-1220,-636,295,386,1070,1210,1827,368,342,1120,-1440,2356,354,350,1430,1440,-1538,248,360,1790]
    for(let i=0;i<T.length;i+=5)A(T[i],T[i+1],T[i+2],T[i+3],T[i+4])
    for(const g of [-1,1]){
      for(let j=0;j<11;j++){
        const z=870*j-4590,x=g*(1670+R()*545)
        A(x,z,462+R()*335,461+R()*391,980+R()*997)
        A(x+g*(415+R()*365),z+505,245+R()*271,350+R()*307,770+R()*920)
        A(g*(5650+R()*1300),z+120,740+R()*760,951+R()*463,1130+R()*893)
      }
      for(let j=0;j<7;j++)A(j*1130-3400,g*(5320+650*R()),523+R()*719,631+R()*904,710+R()*1180)
    }
    return L
  }
  for(const g of [-1,1]){
    if(map==='canyon')for(let j=0;j<9;j++){
      const z=(j-4)*1670
      L.push([g*(1820+150*S(j*3.5+g))+340*S(z*.00082+.3),z,1510,1650,550+165*Q(j*3+g),19+j*6+g,1],[g*4700,z+200,2600,1930,850+290*S(j*2+g),130+j+g,1],[g*9400,z,3600,3200,1430,240+j+g,1])
    }
    if(map==='fjord')for(let j=0;j<7;j++){
      const z=(j-3)*2320
      L.push([g*(2440+430*Q(4*j+g))+ax(z),z,1830,2400,1530+420*Q(j*3.8+g),44+j*4+g,2],[g*6050,z,3400,4100,2120+380*S(j*2),160+j+g,2],[g*10800,z,3710,4800,2720,100+j+g,2])
    }
    if(map==='caldera')for(let j=0;j<8;j++){const t=j*2.4+g*.52;L.push([Q(t)*8120,S(t)*8120,2160,1780,1060+340*Q(j*6+g),314+j*3+g])}
    else L.push([560*g,g*10800,6200,3900,2100,66+g,map==='canyon'?1:2])
  }
  if(map==='canyon'){
    for(const [x,z,r,h] of [[335,620,175,620],[-590,-1020,214,745],[580,-1870,150,305],[-224,2240,130,351],[1120,2180,140,290],[580,4970,156,420],[-360,-4600,175,445]])L.push([x,z,r,r*1.24,h,x*.088,1])
    L.push([-970,610,477,810,745,302,1],[1090,-790,577,800,715,419,1])
  }
  if(map==='fjord')L.push([647,1580,535,850,480,95,2],[-760,-920,440,680,570,322,2])
  if(map==='caldera'){
    L.push([1710,-1060,2040,2310,1360,27,3],[-2270,1640,1890,1820,1070,78,3],[3100,3710,2020,1500,1140,92,3],[-2730,-3600,1490,1820,930,34,3])
    for(let i=0;i<23;i++){
      if(i===6||i===17||i===12||i===22)continue
      const t=i*2*Math.PI/23,r=4460+390*Q(i*5.12)
      L.push([Q(t)*r,S(t)*r,1250,1040,475+310*S(i*2.62),65+i*3])
    }
  }
  return L
}
let RG=null,VM={},CM={},nv=0
function vtx(i,j,o){
  const k=(i*400+j)*2+o;let v=VM[k]
  if(v===undefined){
    const x=(i+o*.5)*GC,z=(j+o*.5)*GC;v=0;W+=1;nv++
    for(const r of RG)if(x>r[0]-r[2]&&x<r[0]+r[2]&&z>r[1]-r[3]&&z<r[1]+r[3]){const h=hill(r,x,z);W+=r[6]===4?2:5;if(h>v)v=h}
    VM[k]=v
  }
  return v
}
const GC=90
function gh(x,z){
  if(!RG){
    const i=Math.floor((x+6400)/320),j=Math.floor((z+6400)/320)
    return i<0||j<0||i>39||j>39?500:GA[j*40+i]
  }
  const i=Math.floor(x/GC),j=Math.floor(z/GC),k=i*400+j
  let v=CM[k]
  if(v===undefined){
    v=Math.max(vtx(i,j,0),vtx(i+1,j,0),vtx(i,j+1,0),vtx(i+1,j+1,0),vtx(i,j,1))
    if(cst){
      if(z>-1790&&z<-1580&&x>-1480&&x<1210)v=Math.max(v,x>-560&&x<-380||x>380&&x<560?300:125)
      if(x>-620&&x<-430&&z>2000&&z<2200)v+=62
    }
    CM[k]=v
  }
  return v
}
let cst=false
function dirAng(x,y,z){return [Math.atan2(-x,-z),Math.atan2(y,Math.sqrt(x*x+z*z))]}
function tgt(o,t){return {x:o.x+o.vx*t+.5*acc.x*t*t,y:o.y+o.vy*t+.5*acc.y*t*t,z:o.z+o.vz*t+.5*acc.z*t*t}}
function lead(o,p,t0,vb){
  let q=tgt(o,t0),t=0
  for(let i=0;i<3;i++){t=Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)/vb;q=tgt(o,t0+t)}
  return {d:{x:q.x-p.x,y:q.y-p.y,z:q.z-p.z},t,r:t*vb,q}
}
function missEl(o,f,p,L){
  const k=L.d.x*f.x+L.d.y*f.y+L.d.z*f.z
  if(k<=0)return 99
  const b=AA.worldToBody(o,{x:p.x+f.x*k-L.q.x,y:p.y+f.y*k-L.q.y,z:p.z+f.z*k-L.q.z})
  return Math.hypot(b.x/4.4,b.y/1.4,b.z/7.4)
}
// ---- point mass flight
function mk(a,jet,ax,n,su,rf,w){
  return {x:a.x,y:a.y,z:a.z,vx:a.vx,vy:a.vy,vz:a.vz,ux:ax.up.x,uy:ax.up.y,uz:ax.up.z,n,su,K:J[jet],rf,w:w||0,nx:ax.forward.x,ny:ax.forward.y,nz:ax.forward.z,v:Math.hypot(a.vx,a.vy,a.vz)}
}
// th: -1 idle, 0 dry, 1 boost
function stp(p,ax,ay,az,h,th){
  W++
  const K=p.K,v=p.v,fx=p.vx/v,fy=p.vy/v,fz=p.vz/v
  let k=ax*fx+ay*fy+az*fz
  ax-=k*fx;ay-=k*fy;az-=k*fz
  const m=Math.sqrt(ax*ax+ay*ay+az*az)+1e-6
  let ux=p.ux,uy=p.uy,uz=p.uz
  k=ux*fx+uy*fy+uz*fz
  ux-=k*fx;uy-=k*fy;uz-=k*fz
  k=1/(Math.sqrt(ux*ux+uy*uy+uz*uz)+1e-6);ux*=k;uy*=k;uz*=k
  const wx=fy*uz-fz*uy,wy=fz*ux-fx*uz,wz=fx*uy-fy*ux
  const ph=Math.atan2((wx*ax+wy*ay+wz*az)/m,(ux*ax+uy*ay+uz*az)/m),mr=K[6]*p.rf*h
  p.w+=((ph>mr?mr:ph<-mr?-mr:ph)-p.w)*(1-Math.exp(-h/.11))
  const r=p.w,cr=Math.cos(r),sr=Math.sin(r)
  ux=ux*cr+wx*sr;uy=uy*cr+wy*sr;uz=uz*cr+wz*sr
  const rem=Math.abs(ph-r),q=.6125*v*v*(1-.000095*p.y)/K[0]
  let lim=(K[1]+(K[7]?K[7]*bl((v-201)/129):0)+(K[0]===225?1.55*bl((v-204)/65):0))*(1-K[2]*p.su)
  const lc=q*1.42/9.81;if(lc<lim)lim=lc
  let nc=m/9.81;if(nc>lim)nc=lim
  nc=rem<1.4?nc*Math.cos(rem):.3
  p.n+=(nc-p.n)*(1-Math.exp(-h/.2))
  const n=p.n*9.81,cL=n/q,al=(cL-.12)/4.85
  const T=(th<0?0:K[3]+(th>0?K[4]:0))*(1-.00007*p.y),D=q*(.026+.099*K[5]*cL*cL+(K[0]===225?.075*bl((v-182)/84)*bl((Math.abs(p.n)-3)/4):K[0]===235.2?.085*bl((p.n-4.5)/4.5):0))
  const l=(T-D)*h
  p.vx+=ux*n*h+fx*l;p.vy+=uy*n*h+fy*l-9.81*h;p.vz+=uz*n*h+fz*l
  p.x+=p.vx*h;p.y+=p.vy*h;p.z+=p.vz*h
  p.v=Math.sqrt(p.vx*p.vx+p.vy*p.vy+p.vz*p.vz)+1e-6
  const hv=bl((Math.abs(p.n)-5.2)/2.4);p.su+=(hv-p.su)*(1-Math.exp(-h*(hv>p.su?.46:.7)))
  p.ux=ux;p.uy=uy;p.uz=uz
  const ca=Math.cos(al),sa=Math.sin(al)
  p.nx=fx*ca+ux*sa;p.ny=fy*ca+uy*sa;p.nz=fz*ca+uz*sa
}
// ---- missile, q ticks
function mstep(m,x,y,z,vx,vy,vz,q){
  const S=m.S;m.age+=q
  let gx=x,gy=y,gz=z,grip=1
  if(m.e){
    const k=(m.ek+=q),fade=bl((k-S[3]+7)/15),dr=k/60*(.76-.49*bl(k/36)),e=m.e
    const hx=e[0]+e[3]*dr-m.x,hy=e[1]+e[4]*dr-.4*bl(k/24)-m.y,hz=e[2]+e[5]*dr-m.z
    if(hx*m.dx+hy*m.dy+hz*m.dz>0){gx+=(hx+m.x-gx)*(1-fade);gy+=(hy+m.y-gy)*(1-fade);gz+=(hz+m.z-gz)*(1-fade)}
    grip=.05+.95*fade;if(fade>=1)m.e=null
  }
  gx-=m.x;gy-=m.y;gz-=m.z
  let k=1/(Math.sqrt(gx*gx+gy*gy+gz*gz)+1e-6);gx*=k;gy*=k;gz*=k
  const age=m.age,bo=m.lu?0:S[5]*(1-bl((age-29)/31))
  const arc=q*S[2]*bl((age-8)/12)*grip*(1+.6*bo-(S[1]===52?.26:.43)*bl((age-55)/40))
  const c=cl(gx*m.dx+gy*m.dy+gz*m.dz,-1,1),an=Math.acos(c)
  if(an<=arc){m.dx=gx;m.dy=gy;m.dz=gz}
  else if(an>1e-5){
    const s1=Math.sin(an),a=Math.sin(an-arc)/s1,b=Math.sin(arc)/s1
    m.dx=m.dx*a+gx*b;m.dy=m.dy*a+gy*b;m.dz=m.dz*a+gz*b
  }
  const pc=(m.p0+(S[0]-m.p0)*bl((age-5)/S[1]))*q
  m.x+=m.dx*pc;m.y+=m.dy*pc;m.z+=m.dz*pc
}
// fly missile against path [x,y,z,vx,vy,vz]*, dt; returns [min distance, time]
function msim(m0,path,h,fl){
  const m={x:m0.x,y:m0.y,z:m0.z,dx:m0.dx,dy:m0.dy,dz:m0.dz,p0:m0.p0,age:m0.age,S:m0.S,lu:m0.lu,e:m0.e,ek:m0.ek};let best=1e9,bt=9,px=0,py=0,pz=0,first=1,n=path.length/6-1,t=0,T=n*h
  const life=m.S[4]
  while(t<T){
    const i=Math.min(n-1,Math.floor(t/h)),f=t/h-i,a=i*6
    const X=path[a]+(path[a+6]-path[a])*f,Y=path[a+1]+(path[a+7]-path[a+1])*f,Z=path[a+2]+(path[a+8]-path[a+2])*f
    if(fl>=0&&t>=fl&&!m.lu){m.lu=1;m.e=[X,Y,Z,path[a+3],path[a+4],path[a+5]];m.ek=0}
    const rx=m.x-X,ry=m.y-Y,rz=m.z-Z,d=Math.sqrt(rx*rx+ry*ry+rz*rz)
    if(!first){
      // closest on segment
      const sx=rx-px,sy=ry-py,sz=rz-pz,L=sx*sx+sy*sy+sz*sz+1e-9,u=cl(-(px*sx+py*sy+pz*sz)/L,0,1)
      const e=Math.sqrt((px+sx*u)**2+(py+sy*u)**2+(pz+sz*u)**2)
      if(e<best){best=e;bt=t}
      if(d>best+12&&best<200)break
    }
    first=0;px=rx;py=ry;pz=rz
    if(m.age>life)break
    W++
    const q=d<110?1:d<260?2:d<700?3:6
    mstep(m,X,Y,Z,path[a+3],path[a+4],path[a+5],q);t+=q/60
  }
  return [best,bt,Math.sqrt(px*px+py*py+pz*pz)]
}
const phit=d=>1-bl((d-6)/11)
const dmg=(d,m)=>m.S===MS.nova?16*phit(d)+16*(1-bl((d-C.nr)/C.nw)):phit(d)*m.S[6]

function track(view,s,o){ // maintain incoming missile estimates
  const ic=view.incomingCount
  if(ps)for(const m of trk){
    for(let k=1;k<=6;k++){
      const f=k/6,X=ps.x+(s.x-ps.x)*f,Y=ps.y+(s.y-ps.y)*f,Z=ps.z+(s.z-ps.z)*f
      if(m.fl===k-1&&!m.lu){m.lu=1;m.e=[X,Y,Z,s.vx,s.vy,s.vz];m.ek=0}
      mstep(m,X,Y,Z,s.vx,s.vy,s.vz,1)
    }
    m.fl=-1
  }
  if(ic>pc||ic>trk.length){
    const S=MS[view.incomingType]||MS.standard
    let L=view.visible?o:lastE
    const R=view.incomingRange||3000
    let m
    if(L){
      const f=view.visible?AA.forward(o):AA.unit({x:s.x-L.x,y:s.y-L.y,z:s.z-L.z})
      const v=Math.hypot(L.vx,L.vy,L.vz)
      m={x:L.x,y:L.y,z:L.z,dx:f.x,dy:f.y,dz:f.z,p0:v/60+.69,age:3}
    }else m={x:s.x-s.vx/s.speed*R,y:s.y,z:s.z-s.vz/s.speed*R,dx:s.vx/s.speed,dy:0,dz:s.vz/s.speed,p0:4,age:30}
    m.S=S;m.fl=-1;m.lu=0;m.e=null;m.ek=0
    trk.push(m)
  }
  while(trk.length>ic){ // drop passed / farthest-behind
    let w=0,wv=-1e9
    trk.forEach((m,i)=>{const x=s.x-m.x,y=s.y-m.y,z=s.z-m.z,v=-(x*m.dx+y*m.dy+z*m.dz)/Math.hypot(x,y,z)+m.age*.001;if(v>wv){wv=v;w=i}})
    trk.splice(w,1)
  }
  if(trk.length&&view.incomingRange){
    let b=null,bd=1e9
    for(const m of trk){m.r=Math.hypot(m.x-s.x,m.y-s.y,m.z-s.z);if(m.r<bd){bd=m.r;b=m}}
    const k=view.incomingRange/bd
    b.x=s.x+(b.x-s.x)*k;b.y=s.y+(b.y-s.y)*k;b.z=s.z+(b.z-s.z)*k;b.r=view.incomingRange
  }
  pc=ic
}
function lims(s){
  const K=J[s.jet]
  return (K[1]+K[7]*bl((s.speed-201)/129)+(s.jet==='falcon'?1.55*bl((s.speed-204)/65):0)+1.15*s.flapPosition*(1-.64*s.wing))*(1-K[2]*s.sustained)*(1-.32*s.wing)*(1-.22*s.tail)*(1-.28*s.hull)
}
let pts=0
function pilot(view){
  const s=view.self,o=view.other,vis=view.visible,ld=view.loadout,T=view.time,map=view.map
  if(!GA){
    GA=[];cst=map==='coast'
    if(map==='city')for(const c of GS){let v=c.charCodeAt(0);if(v>92)v--;GA.push((v-35)*25)}
    else RG=regions(map)
  }
  W=0
  const act={thrust:1,boost:false,fire:false,missile:false,flare:false,flaps:false}
  const [vb,gr,dps]=GUN[s.gun],pod=s.pack.includes('P')
  const md=dps+(pod?34:0)
  if(vis){
    const v={x:o.vx,y:o.vy,z:o.vz}
    if(pv&&T-pt<.15){
      const k=.65,h=T-pt
      acc.x+=((v.x-pv.x)/h-acc.x)*k;acc.y+=((v.y-pv.y)/h-acc.y)*k;acc.z+=((v.z-pv.z)/h-acc.z)*k
      const m=Math.hypot(acc.x,acc.y,acc.z);if(m>115){acc.x*=115/m;acc.y*=115/m;acc.z*=115/m}
    }else acc={x:0,y:0,z:0}
    pv=v;pt=T;lastE={x:o.x,y:o.y,z:o.z,vx:o.vx,vy:o.vy,vz:o.vz};epack=o.pack||epack
  }else if(lastE){
    const h=.1;lastE.x+=lastE.vx*h;lastE.y=Math.max(lastE.y+lastE.vy*h,gh(lastE.x,lastE.z)*.7+100);lastE.z+=lastE.vz*h
  }
  track(view,s,o)
  const axm=AA.axes(s),nose=axm.forward
  const E=vis?o:lastE
  const R=E?Math.hypot(E.x-s.x,E.y-s.y,E.z-s.z):16400
  const eg=GUN[o.gun]||GUN.classic,ed=eg[2]+(epack&&epack.includes('P')?34:0)
  let ang=9,L=null
  if(vis){L=lead(o,{x:s.x+s.vx*.05,y:s.y+s.vy*.05,z:s.z+s.vz*.05},.05,vb);ang=AA.angleBetween(nose,L.d)}
  const fr=Math.min(gr,C.fr)
  // ---------- candidates
  const rf=(pod?.9:1)*(1-.46*s.wing)
  const vh=Math.hypot(s.vx,s.vz)+1e-6,fx=s.vx/s.speed,fy=s.vy/s.speed,fz=s.vz/s.speed
  const rx=-s.vz/vh,rz=s.vx/vh // world right of velocity
  const upx=-fy*s.vx/vh,upy=vh/s.speed,upz=-fy*s.vz/vh
  const eax=vis?AA.axes(o):E?{forward:AA.unit({x:E.vx,y:E.vy,z:E.vz}),up:{x:0,y:1,z:0}}:null
  const en=vis?Math.max(0,(acc.x*eax.up.x+(acc.y+9.81)*eax.up.y+acc.z*eax.up.z)/9.81):1
  const threat=trk.length>0
  let cand=[]
  // [first policy, switch time, second policy, direction]
  const dirs=[]
  for(let k=0;k<8;k++){
    const a=k*Math.PI/4,c=Math.cos(a)*100,q=Math.sin(a)*100
    dirs.push([rx*c+upx*q,upy*q,rz*c+upz*q])
  }
  let Tm=C.T1,mt0=9,mt1=9,gx=3000
  for(const m of trk){const t=m.r/(m.S[0]*60+s.speed*.7);if(t<mt1)mt1=t;if(!m.lu&&t<mt0)mt0=t}
  const dg=mt0<2.5
  if(dg)Tm=cl(mt0-C.tb,.3,1.3)
  if(E){
    cand.push([0,9,0,0,0,0],[2,9,2,0,0,0])
    if(mt1<C.ot)for(let k=0;k<8;k+=8/C.on)cand.push([6,mt1+C.oe,0,...dirs[k].map(x=>x/100)])
    if(!dg)cand.push([1,9,1,0,0,0])
    const cv=((s.vx-E.vx)*(E.x-s.x)+(s.vy-E.vy)*(E.y-s.y)+(s.vz-E.vz)*(E.z-s.z))/R
    if(mt1<3&&R-cv*mt1<C.ri)gx=C.g1
    const T2=cl(R/Math.max(80,cv)-C.brk,.12,1.3)
    if(vis&&!dg&&R<1500&&ang<.5&&cv>80)for(let k=0;k<8;k+=2)cand.push([0,T2,3,...dirs[(k+1)%8]])
  }else cand.push([5,9,5,0,0,0])
  for(let k=0;k<8;k++)cand.push([3,Tm,0,...dirs[k]])
  if(dg)for(let k=0;k<8;k+=C.sk)cand.push([3,Tm,0,...dirs[k].map(x=>x*C.so)])
  for(let k=0;k<8;k+=2)cand.push([3,9,3,...dirs[k]])
  cand.push([4,9,4,0,0,0])
  // a runner has to be chased at full speed
  const away=E?((E.x-s.x)*E.vx+(E.y-s.y)*E.vy+(E.z-s.z)*E.vz)/R:0
  const VT=away>60&&R>C.cr?320:R>C.vs?C.vf:C.vt
  const WL=C.wl-(vis&&view.locked&&!s.flight?230:0)
  const H=C.H,h=C.dt
  let best=-1e9,bi=0,bA=null,bpath=null,bth=0,all=[]
  const flAv=s.flares>0&&s.flareCD<30
  const cx=-s.x*.6,cz=-s.z*.6
  for(let ci=0;ci<cand.length&&W<WL;ci++){
    const c=cand[ci],p=mk(s,s.jet,axm,s.normalG,s.sustained,rf,s.rollVelocity*h)
    const e=E?mk(E,o.jet,eax,en,.3,1):null
    let sc=0,A0=null,th0=0,w=1,path=[p.x,p.y,p.z,p.vx,p.vy,p.vz]
    for(let i=0;i<H;i++){
      const t=i*h
      let ax,ay,az,dx=0,dy=0,dz=0,D=1e4
      if(e){dx=e.x-p.x;dy=e.y-p.y;dz=e.z-p.z;D=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-6}
      let md0=t<c[1]?c[0]:c[2];if(!e&&md0===0)md0=5
      if(md0===3){ax=c[3];ay=c[4]+9.81;az=c[5]}
      else if(md0===4||md0===5){ // extend / search
        let tx=-dx,ty=0,tz=-dz
        if(md0===5){tx=cx-p.x*.4;tz=cz-p.z*.4;ty=0}
        const fl=Math.max(gh(p.x+p.vx*1.2,p.z+p.vz*1.2),gh(p.x+p.vx*2.4,p.z+p.vz*2.4),gh(p.x+p.vx*3.6,p.z+p.vz*3.6),md0===5?C.sa:0)+280
        ty=cl((fl-p.y)*.8,-220,500)
        const m=1/(Math.sqrt(tx*tx+tz*tz)+1);tx*=m*500;tz*=m*500
        const k=1/Math.sqrt(tx*tx+ty*ty+tz*tz),g=p.v*2
        ax=(tx*k-p.vx/p.v)*g;ay=(ty*k-p.vy/p.v)*g+9.81;az=(tz*k-p.vz/p.v)*g
      }else{
        const tl=md0===0?D/vb:md0===2?-.75:0
        let X=dx+e.vx*tl,Y=dy+e.vy*tl,Z=dz+e.vz*tl
        if(md0===6){const q=D*C.od;X+=c[3]*q;Y+=c[4]*q;Z+=c[5]*q}
        const k=1/(Math.sqrt(X*X+Y*Y+Z*Z)+1e-6),g=p.v*C.k
        const ff=C.ff*p.v/D
        ax=(X*k-p.nx)*g+(e.vx-p.vx)*ff;ay=(Y*k-p.ny)*g+9.81+(e.vy-p.vy)*ff;az=(Z*k-p.nz)*g+(e.vz-p.vz)*ff
      }
      const am=Math.sqrt(ax*ax+ay*ay+az*az)
      const th=am>50?(p.v>C.cor+8?-1:p.v<C.cor-6?1:0):(p.v<VT?1:p.v<VT+25?0:-1)
      if(!i){A0=[ax,ay,az];th0=th}
      stp(p,ax,ay,az,h,th>0&&s.boost<8?0:th)
      if(e){
        const x0=dx,y0=dy,z0=dz
        // enemy: keep observed accel briefly then pursue
        if(t<.35&&vis)stp(e,acc.x,acc.y+9.81,acc.z,h,0)
        else{
          const tl=D/eg[0],X=-dx+p.vx*tl,Y=-dy+p.vy*tl,Z=-dz+p.vz*tl,k=1/(Math.sqrt(X*X+Y*Y+Z*Z)+1e-6),g=e.v*3
          stp(e,(X*k-e.nx)*g,(Y*k-e.ny)*g+9.81,(Z*k-e.nz)*g,h,e.v<190?1:0)
        }
        dx=e.x-p.x;dy=e.y-p.y;dz=e.z-p.z;D=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-6
        if(D<gr*1.15){
          const tl=D/vb,X=dx+e.vx*tl,Y=dy+e.vy*tl,Z=dz+e.vz*tl,k=(X*p.nx+Y*p.ny+Z*p.nz)/Math.sqrt(X*X+Y*Y+Z*Z),sg=(md0===0?C.sl:C.sg)+5/D
          if(k>.6)sc+=w*h*C.wg*md*cl((gx-D)/C.g2,0,1)*Math.exp(-(1-k)/(sg*sg))
        }
        if(D<eg[1]*1.15){
          const tl=D/eg[0],X=-dx+p.vx*tl,Y=-dy+p.vy*tl,Z=-dz+p.vz*tl,k=(X*e.nx+Y*e.ny+Z*e.nz)/Math.sqrt(X*X+Y*Y+Z*Z),sg=C.sg+5/D
          if(k>.6)sc-=w*h*C.wd*ed*cl((gx-D)/C.g2,0,1)*Math.exp(-(1-k)/(sg*sg))
        }
        if(D<260){
          const sx=dx-x0,sy=dy-y0,sz=dz-z0,u=cl(-(x0*sx+y0*sy+z0*sz)/(sx*sx+sy*sy+sz*sz+1e-6),0,1),q=(x0+sx*u)**2+(y0+sy*u)**2+(z0+sz*u)**2
          if(q<2500)sc-=w*C.co*Math.exp(-q/C.cw)
        }
      }
      const fl=gh(p.x,p.z)
      if(p.y<fl+70){
        sc-=w*h*C.gp*(14+Math.min(60,(fl+70-p.y)*.6))
        if(RG&&p.y<fl+12){sc-=w*120*C.gp;path.push(p.x,p.y,p.z,p.vx,p.vy,p.vz);break}
      }
      if(p.y>4200)sc-=w*h*20
      const rr=p.x*p.x+p.z*p.z;if(rr>6.1e7)sc-=w*h*20
      w*=.965
      path.push(p.x,p.y,p.z,p.vx,p.vy,p.vz)
    }
    if(p.y<2600){ // recoverable at the end of the plan?
      const sg=-p.vy/p.v,cg=Math.sqrt(1-sg*sg),need=sg>0?p.v*p.v/58*(1-cg)+45:30
      let g1=p.y-gh(p.x,p.z)-need
      for(const t of [.5,1,1.6]){const q=p.y+p.vy*Math.min(t,.5)+(t>.5?(t-.5)*70:0)-gh(p.x+p.vx*t,p.z+p.vz*t)-25;if(q<g1)g1=q}
      if(g1<0)sc-=w*C.gp*(12+Math.min(70,-g1*.45))
    }
    if(e){
      const dx=e.x-p.x,dy=e.y-p.y,dz=e.z-p.z,D=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-6
      const am=(dx*p.nx+dy*p.ny+dz*p.nz)/D,ae=-(dx*e.nx+dy*e.ny+dz*e.nz)/D
      sc+=C.wp*(am-ae)/(1+D/2500)
      const cz=-((e.vx-p.vx)*dx+(e.vy-p.vy)*dy+(e.vz-p.vz)*dz)/D
      if(cz>60&&D<2600){const la=Math.acos(cl(am,-1,1))/C.tr-Math.max(0,D-C.dz)/cz;if(la>0)sc-=C.wz*Math.min(la,2.5)}
      sc+=C.we*cl((p.v*p.v-e.v*e.v)/19.6+p.y-e.y,-400,400)
      sc-=C.wr*Math.max(0,D-500)/1000
      if(p.v<130)sc-=(130-p.v)*.3
    }
    let mp=0,mt=9
    c.f=-1
    for(const m of trk){
      let ph=0
      const D=m.S[6]
      const q=m.r>1300*H*h+400?[1e9,H*h,800]:msim(m,path,h,-1)
      out(d=>{if(m.S===MS.nova&&!m.lu)d.x=(d.x||'')+' '+c[0]+':'+q[0].toFixed(0)+'@'+q[1].toFixed(1)})
      if(q[0]<30)ph=dmg(q[0],m)
      else if(q[1]>H*h-.2&&q[2]<900){ // still inbound at the horizon: prefer beam
        const X=p.x-m.x,Y=p.y-m.y,Z=p.z-m.z
        ph=.35*D*Math.abs(X*p.vx+Y*p.vy+Z*p.vz)/(Math.hypot(X,Y,Z)*p.v)
      }
      if(q[0]<30&&ph>5&&flAv&&!m.lu){
        const tf=Math.max(s.flareCD/60,q[1]-C.fl),g=msim(m,path,h,tf),pf=dmg(g[0],m)+C.fc
        if(pf<ph){ph=pf;if(c.f<0||tf<c.f)c.f=tf}
      }
      mp+=ph
    }
    sc-=mp*C.wm
    if(ci===pick)sc+=mt0<C.cm?C.hm:C.hy
    all.push([sc,ci,mp])
    if(sc>best){best=sc;bi=ci;bA=A0;bpath=path;bth=th0}
    c.A=A0;c.p=path;c.th=th0;c.sc=sc
  }
  // ---------- terrain verification (max 4 terrain calls)
  let calls=8,emerg=false
  const order=cand.filter(c=>c.p).sort((a,b)=>b.sc-a.sc)
  let ch=null
  if(RG)ch=order[0]
  for(let q=0;q<2&&!ch;q++){
    const c=order[q];let ok=true
    for(const t of q?[6]:[4,8,13]){
      const i=t*6,X=c.p[i],Y=c.p[i+1],Z=c.p[i+2]
      if(Y>gh(X,Z)+40)continue
      const g=AA.terrain(X,Z);calls--
      if(g&&Y<g.surface+28+(t>6?12:0)){ok=false;break}
    }
    if(ok)ch=c
  }
  if(!ch){ch=order[0];emerg=true}
  if(view.obstacleAhead&&view.obstacleAhead.seconds<1.5)emerg=true
  const A=ch.A,mode=ch[0]
  pick=cand.indexOf(ch)
  out(d=>{d.mode=ch.slice(0,1)+':'+cand.indexOf(ch);d.sc=ch.sc.toFixed(0)})
  out(d=>{d.n=(d.n||0)+1;d['m'+mode]=(d['m'+mode]||0)+1;if(emerg)d.em=(d.em||0)+1})
  // ---------- controls
  const th=ch.th
  act.thrust=th<0?-1:1;act.boost=th>0&&s.boost>3
  act.flaps=s.speed<200&&Math.hypot(A[0],A[1],A[2])>50
  out(d=>{d.aim='-'})
  const aim=vis&&mode<2&&R<gr*1.6&&ang<.55&&!emerg
  if(aim){
    // direct body-axis tracking: nominal law plus exact short predictions
    const K=J[s.jet],mr=K[6]*rf,D=Math.max(60,R),l0=lead(o,{x:s.x+s.vx*.1,y:s.y+s.vy*.1,z:s.z+s.vz*.1},.1,vb),u0=AA.unit(l0.d),g=s.speed*C.ka,f=s.speed/D
    const q=.6125*s.speed*s.speed*(1-.000095*s.y)/(K[0]/(1-.31*s.wing)),lim=lims(s),cm=Math.min(lim,q*(1.42+.27*s.flapPosition)/9.81)
    const base=vh/s.speed*Math.cos(s.bank)
    const w0=AA.worldToBody(s,{x:(u0.x-nose.x)*g+(o.vx-s.vx)*f+acc.x*C.af,y:(u0.y-nose.y)*g+(o.vy-s.vy)*f+9.81+acc.y*C.af,z:(u0.z-nose.z)*g+(o.vz-s.vz)*f+acc.z*C.af})
    let ph=Math.atan2(w0.x,w0.y),m=Math.hypot(w0.x,w0.y)
    if(Math.abs(ph)>1.8&&m<22)ph+=ph>0?-Math.PI:Math.PI
    const up2=n=>n>base?cl((n-base)/(lim-base),0,1):cl((n-base)/(base+3.75),-1,0)
    let n=cl(w0.y/9.81,-2.5,cm),ru=0,bs=null
    const bk=cl(ph*C.kr/mr*Math.min(1,m/12),-1,1),Su=.5*9.81/(q*4.85),Sr=s.jet==='falcon'?.019:.0125
    for(let k=0;k<(pts<6500?3:pts<9600?2:1)&&calls>0;k++){
      const a={bodyAxes:true,bankKey:bk,up:up2(n),rudder:ru,thrust:act.thrust,boost:act.boost,flaps:act.flaps}
      const tr=AA.predictTrajectory([{ticks:6,action:a},{ticks:2,action:a}]);calls--;pts+=9
      if(!tr||tr.impactAt!==null)break
      let mn=99
      for(const j of [0,2,4,5]){
        const w=tr.track[j],f=AA.forward(w),mz=AA.plus(w,AA.bodyToWorld(w,{x:-1.13,y:0,z:-3.1})),l=lead(o,mz,(j+1)/60,vb)
        if(l.r<fr)mn=Math.min(mn,missEl(o,f,mz,l))
      }
      const e=tr.track[7],l6=lead(o,AA.plus(e,AA.bodyToWorld(e,{x:C.mx,y:0,z:-3})),8/60,vb),eb=AA.worldToBody(e,AA.unit(l6.d)),z=Math.hypot(eb.x,eb.y)
      if(!bs||z<bs.z)bs={z,mn,a}
      n=cl(n+eb.y/Su,-3,cm);ru=cl(ru+eb.x/Sr,-1,1)
    }
    if(bs){
      act.bodyAxes=true;act.bankKey=bs.a.bankKey;act.up=bs.a.up;act.rudder=bs.a.rudder
      if(bs.mn<C.fire)act.fire=true
      out(d=>{d.aim='z'+(bs.z*1000).toFixed(0)+' mn'+bs.mn.toFixed(2)+' ph'+ph.toFixed(2)+' n'+n.toFixed(1)+' ru'+ru.toFixed(2)})
    }else act.pointer={right:cl(wrap(s.yaw-Math.atan2(-L.d.x,-L.d.z)),-1,1),up:cl(Math.atan2(L.d.y,Math.hypot(L.d.x,L.d.z))-s.pitch,-1,1)}
  }else if(emerg){
    const f=view.terrainFan
    let r=0
    if(f&&(view.obstacleAhead||f.center.eta!==null&&f.center.near>s.y))r=f.left.crest<f.right.crest?-.5:.5
    act.pointer={right:r,up:cl(.75-s.pitch,-1,1)};act.thrust=1;act.boost=true
  }else{
    // body-axis steering on the lift vector
    const b=AA.worldToBody(s,{x:A[0],y:A[1],z:A[2]}),m=Math.hypot(b.x,b.y)
    const q=.6125*s.speed*s.speed*(1-.000095*s.y)/(J[s.jet][0]/(1-.31*s.wing)),K=J[s.jet]
    if(m<16){
      const g=1/Math.hypot(A[0]+s.vx*2,A[1]-9.81+s.vy*2,A[2]+s.vz*2)
      const a=dirAng(A[0]+s.vx*2,A[1]-9.81+s.vy*2,A[2]+s.vz*2)
      act.pointer={right:cl(wrap(s.yaw-a[0]),-1,1),up:cl(a[1]-s.pitch,-1,1)}
    }else{
      const ph=Math.atan2(b.x,b.y),mr=K[6]*rf
      const lim=lims(s)
      const cm=Math.min(lim,q*(1.42+.27*s.flapPosition)/9.81)
      const n=Math.abs(ph)<1.45?Math.min(cm,m/9.81)*Math.cos(ph):.2
      const base=vh/s.speed*Math.cos(s.bank)
      act.bodyAxes=true
      act.bankKey=cl(ph*7/mr,-1,1)
      act.up=n>base?cl((n-base)/(lim-base),0,1):cl((n-base)/(base+3.75),-1,0)
    }
  }
  if(vis&&s.gun==='stream'&&R<C.fr*1.12+110&&ang<.2&&s.heat<12&&R>C.fr)act.fire=true
  // ---------- flares
  if(trk.length&&s.flares>0&&s.flareCD===0){
    if(ch.f>=0&&ch.f<.06){act.flare=true;for(const m of trk)m.fl=0}
  }
  // ---------- missiles
  const rem=ld.remaining
  if(rem&&!s.flight){
    const cv2=E?((s.vx-E.vx)*(E.x-s.x)+(s.vy-E.vy)*(E.y-s.y)+(s.vz-E.vz)*(E.z-s.z))/R:0,rdy=Math.max(s.recycle||0,ld.selected==='comet'?62-s.lock:62)/60
    const ord=C.ps?(R<C.mr&&(cv2<150||R-cv2*rdy>C.rr||ld.selected==='comet'&&s.lock>30&&!s.recycle)?['comet','twin','standard','nova','swift']:C.ps===2?['comet','standard','nova','swift','twin']:['swift','standard','nova','twin','comet']):R<1300?['swift','standard','twin','nova','comet','horizon']:R>2500?['horizon','standard','comet','twin','swift','nova']:['standard','comet','twin','nova','swift','horizon']
    for(const k of ord)if(rem[k]>0&&(k!=='horizon'||R>1600&&!ld.horizonWait)){act.select=k;break}
  }
  if(vis&&view.locked&&!s.flight&&MS[s.missile]&&R>250&&W<1000){
    const S=MS[s.missile],f=nose
    const m={x:s.x+s.vx*.05,y:s.y+s.vy*.05,z:s.z+s.vz*.05,dx:f.x,dy:f.y,dz:f.z,p0:s.speed/60+.69,age:0,S,lu:0,e:null,ek:0}
    let hit=0,cnt=0
    const lx=E.x-s.x,ly=E.y-s.y,lz=E.z-s.z
    const cr=AA.unit({x:lz*1,y:0,z:-lx*1})
    const Z=[[acc.x,acc.y,acc.z],[cr.x*90,0,cr.z*90],[-cr.x*90,0,-cr.z*90],[0,90,0],[0,-70,0]]
    const n=Math.min(22,Math.ceil((R/700+1.2)/.15))
    for(let i=0;i<Z.length;i++){
      const e=mk(E,o.jet,eax,en,.3,1),pa=[e.x,e.y,e.z,e.vx,e.vy,e.vz]
      for(let k=0;k<n;k++){const u=i>0&&k<2?Z[0]:Z[i];stp(e,u[0],u[1]+9.81,u[2],.15,0);pa.push(e.x,e.y,e.z,e.vx,e.vy,e.vz)}
      const q=msim(m,pa,.15,-1);hit+=phit(q[0]-1)*(i?1:2);cnt+=i?1:2
    }
    if(hit/cnt>C.ml)act.missile=true
    out(d=>{d.lk=(d.lk||0)+1;if(act.missile)d.ms=(d.ms||0)+1})
  }
  if(s.ammo<ld.clip*.35&&!s.reload&&(R>1500||ang>1.2&&R>700))act.reload=true
  out(d=>{if(!(d.W>W))d.W=W})
  out(d=>{d.trk=trk;d.fl=act.flare})
  ps={x:s.x,y:s.y,z:s.z}
  return act
}
