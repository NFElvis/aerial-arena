import {isE7} from '../e7/revision.ts'
// E7 inherits E6 armament, observations and cockpit indications.
export const revision='E6'
export const isE6=(a:object)=>(a as {flightModel?:string}).flightModel===revision||isE7(a)
