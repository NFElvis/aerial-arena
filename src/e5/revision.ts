export const revision='E5'
export const isE5=(a:object)=>(a as {flightModel?:string}).flightModel===revision
