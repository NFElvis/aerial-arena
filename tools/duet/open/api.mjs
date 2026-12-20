// Self-contained. The signed judge installs this same function in each isolated
// interpreter. Only numeric geometry runs here. Expensive trials cross a bounded
// JSON interface, never a live object or a handle to the current match.
export function makeAPI(call){
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
  const norm=a=>Math.hypot(a.x,a.y,a.z)
  const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})
  const mul=(a,k)=>({x:a.x*k,y:a.y*k,z:a.z*k})
  const plus=(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z})
  const unit=a=>{const l=norm(a);return l?mul(a,1/l):{x:0,y:0,z:0}}
  const velocity=a=>({x:a.vx,y:a.vy,z:a.vz})
  function axes(a){
    const y=a.yaw,p=a.pitch,b=a.bank+(a.spin||0)
    const cy=Math.cos(y),sy=Math.sin(y),cp=Math.cos(p),sp=Math.sin(p),cb=Math.cos(b),sb=Math.sin(b)
    return {
      forward:{x:-sy*cp,y:sp,z:-cy*cp},
      right:{x:cy*cb+sy*sp*sb,y:cp*sb,z:-sy*cb+cy*sp*sb},
      up:{x:-cy*sb+sy*sp*cb,y:cp*cb,z:sy*sb+cy*sp*cb}
    }
  }
  function worldToBody(a,v){
    const {forward,right,up}=axes(a)
    return {x:dot(right,v),y:dot(up,v),z:-dot(forward,v)}
  }
  function bodyToWorld(a,v){
    const {forward,right,up}=axes(a)
    return plus(plus(mul(right,v.x),mul(up,v.y)),mul(forward,-v.z))
  }
  function relativeMotion(a,b){
    const delta=sub(b,a),dv=sub(velocity(b),velocity(a))
    return {delta,dv,distance:norm(delta),closing:-dot(unit(delta),dv)}
  }
  const valid=(a)=>!!a&&Number.isFinite(a.x)&&Number.isFinite(a.y)&&Number.isFinite(a.z)
  function angleBetween(a,b){
    const d=norm(a)*norm(b)
    return d?Math.acos(Math.max(-1,Math.min(1,dot(a,b)/d))):null
  }
  // Closest separation of two specified constant-velocity paths in seconds.
  function closest(a,b,seconds){
    const {delta,dv}=relativeMotion(a,b),s=dot(dv,dv)
    const time=s?Math.max(0,Math.min(seconds,-dot(delta,dv)/s)):0
    return {time,distance:norm(plus(delta,mul(dv,time)))}
  }
  const request=(op,...args)=>call([op,...args])
  return Object.freeze({
    version:6,dot,norm,sub,plus,mul,unit,axes,velocity,angleBetween,worldToBody,bodyToWorld,
    forward:a=>axes(a).forward,distance:(a,b)=>norm(sub(a,b)),relativeMotion,closest,valid,
    budget:()=>request('budget'),
    terrain:(x,z)=>request('terrain',x,z),
    lineOfSight:(a,b)=>request('line',a,b),
    envelope:()=>request('envelope'),
    predictFlight:(action,ticks=6,pose=null)=>request('flight',[{ticks,action}],pose,false),
    predictTrajectory:(plan,pose=null)=>request('flight',plan,pose,true),
    projectile:(weapon,target,ticks=30,options={})=>request('shot',weapon,target,ticks,options)
  })
}
