// Historical recording EDIS 41877, Edison Diamond Disc 80638-R, published
// December 1921. No network request and no allocation of the MP3 until use.
declare const EDIS_41877:string
let recording:Blob|undefined
export const archive={
  id:'archive:edis41877',name:'女武神的骑行 · 1921',saved:true,duration:257.88,
  get file(){
    if(!recording){
      const data=atob(EDIS_41877),bytes=new Uint8Array(data.length)
      for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i)
      recording=new Blob([bytes],{type:'audio/mpeg'})
    }
    return recording
  }
} as const
