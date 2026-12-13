// Measure sustained frame pacing. Only move one notch at a time. Several
// fast windows are required before allocating a larger render target.
export class FrameBudget {
  private level=0
  private trend=0
  private cooldown=0
  get scale(){return [1,.875,.75,.65][this.level]}
  reset(){
    this.level=0
    this.trend=0
    this.cooldown=1
  }
  observe(fps:number){
    if(!Number.isFinite(fps)||fps<=0)return false
    if(this.cooldown){this.cooldown--;return false}
    if(fps<45&&this.level<3)this.trend=Math.min(this.trend,0)-1
    else if(fps>=57&&this.level>0)this.trend=Math.max(this.trend,0)+1
    else this.trend=0
    if(this.trend>-2&&this.trend<6)return false
    this.level+=this.trend<0?1:-1
    this.cooldown=2
    this.trend=0
    return true
  }
}
