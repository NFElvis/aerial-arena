import { normalCode } from './bindings.ts'

export const targetHoldMs = 300
export type TargetAction = 'next' | 'toggle'

// Use one monotonic clock in milliseconds. The caller owns the persistent
// camera mode. This object tracks only the current physical press.
export class TargetGesture {
  private held?: {code:string, start:number, fired:boolean}

  get active() { return this.held !== undefined }

  down(code:string, binding:string, now:number, repeat=false):boolean {
    if (this.held || repeat || !code || !Number.isFinite(now) || normalCode(code) !== normalCode(binding)) return false
    this.held = {code, start:now, fired:false}
    return true
  }

  poll(now:number):'toggle'|undefined {
    const h = this.held
    if (!h || h.fired || !Number.isFinite(now) || now < h.start + targetHoldMs) return
    h.fired = true
    return 'toggle'
  }

  up(code:string, now:number):TargetAction|undefined {
    const h = this.held
    if (!h || h.code !== code) return
    this.held = undefined
    if (h.fired || !Number.isFinite(now) || now < h.start) return
    // A long press can begin and end between two frames.
    return now >= h.start + targetHoldMs ? 'toggle' : 'next'
  }

  reset() { this.held = undefined }
}
