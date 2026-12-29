export const revision='E7'
export const isE7=(a:object)=>(a as {flightModel?:string}).flightModel===revision
