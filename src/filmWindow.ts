// Film work is submitted asynchronously. A requestAnimationFrame callback
// is not proof the preceding image was drawn. Keep two GPU batches at most,
// without polling in a loop, reading pixels, or blocking simulation input.
type FilmGL=WebGL2RenderingContext
type Stamp={id:WebGLSync,wall:number}
export class FilmWindow {
 private target?:FilmGL
 private generation=-1
 private pending:Stamp[]=[]
 private debt=0
 private fallback=false
 private lastSubmission=-Infinity

 // A seek, restart, or hidden tab is a new clock origin, not a GPU reset:
 // deleting syncs doesn't cancel the already submitted pictures.
 resetClock(){this.debt=0}
 private discard(){
  const gl=this.target
  if(gl&&!gl.isContextLost())for(const x of this.pending)gl.deleteSync(x.id)
  this.pending.length=0
 }
 private guard(now:number){
  this.discard()
  this.fallback=true
  return now-this.lastSubmission>=100
 }
 private retire(now:number){
  const gl=this.target
  if(!gl)return true
  if(gl.isContextLost()){this.pending.length=0;this.resetClock();return false}
  if(this.fallback)return now-this.lastSubmission>=100
  if(this.pending.length<2)return true
  const x=this.pending[0]
  const result=gl.clientWaitSync(x.id,0,0)
  if(result===gl.ALREADY_SIGNALED||result===gl.CONDITION_SATISFIED){
   gl.deleteSync(x.id);this.pending.shift()
   return true
  }
  if(result===gl.TIMEOUT_EXPIRED&&now-x.wall<12000)return false
  return this.guard(now)
 }
 canPaint(gl:WebGLRenderingContext|FilmGL,generation:number,now:number){
  if(!('fenceSync' in gl))return !gl.isContextLost()&&now-this.lastSubmission>=100
  if(gl!==this.target||generation!==this.generation){
   // The browser may restore a context into the same JS object. Its old
   // sync identities are then invalid and must never be polled/deleted.
   if(gl!==this.target)this.discard()
   this.pending.length=0;this.target=gl;this.generation=generation
   this.fallback=false;this.lastSubmission=-Infinity
   this.resetClock()
  }
  return this.retire(now)
 }
 advance(gl:WebGLRenderingContext|FilmGL,generation:number,now:number,dt:number,automatic=false){
  const ready=this.canPaint(gl,generation,now)
  if(!ready){
   // An automatic ending must still reach the existing results screen
   // on a lost surface. A manual review instead waits at its current pose.
   if(gl.isContextLost()){this.resetClock();return automatic?dt:undefined}
   this.debt=Math.min(.75,this.debt+dt)
   return
  }
  const elapsed=Math.min(.75,this.debt+dt)
  this.resetClock()
  return elapsed
 }
 submitted(now:number){
  this.lastSubmission=now
  const gl=this.target
  if(!gl||this.fallback||gl.isContextLost())return
  const id=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(!id){this.guard(now);return}
  this.pending.push({id,wall:now})
  gl.flush()
 }
}
