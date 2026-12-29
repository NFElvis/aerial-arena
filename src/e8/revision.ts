export const revision='E8'
export const isE8=(a:object)=>(a as {flightModel?:string}).flightModel===revision
