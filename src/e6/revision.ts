export const revision='E6'
export const isE6=(a:object)=>(a as {flightModel?:string}).flightModel===revision
