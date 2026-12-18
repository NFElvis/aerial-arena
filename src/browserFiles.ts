export const readText=async(file:File,limit:number)=>{
  if(file.size>limit)throw Error('文件太大，限 '+(limit/1024)+' KiB')
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer())
}
export function download(filename:string,text:string){
  const url=URL.createObjectURL(new Blob([text],{type:filename.endsWith('.json')?'application/json':'text/plain;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url;a.download=filename
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
