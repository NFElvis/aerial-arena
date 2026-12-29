import {isE8} from '../e8/revision.ts'
// E8 changes combat, keeping the E7 airframes.
export const revision='E7'
export const isE7=(a:object)=>(a as {flightModel?:string}).flightModel===revision||isE8(a)
