import {isE6} from '../e6/revision.ts'
export const revision='E5'
export const isE5=(a:object)=>(a as {flightModel?:string}).flightModel===revision
export const usesE5Flight=(a:object)=>isE5(a)||isE6(a)
