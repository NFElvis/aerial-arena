
// Numeric view IDs are also used by archived routes and cockpit checks.
// Keep those IDs stable, independent of the presentation order.
export const cameras=[
  ['chase','追尾','跟在机尾看飞行','M12 3v17m-9-6 9-7 9 7m-13 6 4-3 4 3'],
  ['film','电影','自动绕机运镜','M3 6h12v12H3z M15 10l6-3v10l-6-3'],
  ['top','俯视','从上方看整片空域','M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15M15 6v15'],
  ['nose','机首','无遮挡看向前方','M3 12h5l4 4 4-4h5 M12 4v4 M12 20v-1'],
  ['left','左翼下','贴近左侧机翼','M21 17L3 12V9l18-4M8 14v4m-2 0h4'],
  ['right','右翼下','贴近右侧机翼','M3 17l18-5V9L3 5m13 9v4m-2 0h4'],
  ['cockpit','座舱','拖动查看仪表','M3 17v-4a9 9 0 0 1 18 0v4M3 18l5-4h8l5 4M9 9h6 M12 6v6'],
  ['escort','伴飞','从机侧看姿态','M8 3v13M3 12l5-5 5 5M16 9v13m-5-4 5-5 5 5'],
  ['observe','观察','拖动环视 · 滚轮缩放','M5 6l1 5 5-1 M6 11a7 7 0 1 1 1 6 M12 12h.1'],
  ['pair','同框','跟随本机看双方','M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4 M5 14l4-4 4 4 M13 10l3-3 3 3'],
  ['director','导播','回看制胜过程','M3 7h18v13H3zM3 7l17-4M8 7l3-4m2 6 3 3-3 3'],
  ['detail','特写','持续跟拍出局机','M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M12 9v6m-3-3h6'],
  ['survivor','胜方','从胜方身后看交会','M4 6l8 7 8-7M4 12l8 7 8-7'],
  ['flight','随行','跟随离架后的轨迹','M3 17L18 5M8 19l12-10M4 10l7-5'],
  ['reverse','出局方','回望来向和失控经过','M3 5l9 8 9-8M3 19l9-6 9 6M12 13V4'],
  ['trail','追弹','跟随本方离架，结束后回到机侧','M3 17l10-10 6-1-1 6-10 10M3 12l4-4M12 21l4-4']
] as const
export const views=cameras.map(row=>row[1])
export const cameraChoices=(solo:boolean)=>[0,8,6,3,7,15,1,9,2,4,5].filter(v=>!solo||v!==9&&v!==2&&v!==15)
export function linkedView(key:string|null,solo:boolean){
  const id=cameras.findIndex(c=>c[0]===key)
  // Old shared single-aircraft clips can still request an overhead shot.
  return id<0||id>=10&&id!==15||solo&&(id===9||id===15)?undefined:id
}
export const endCameras=[10,11,8,9]
export function endingChoices(won:boolean,flight:boolean){
  return [...endCameras,...(won?[12,14]:[]),...(flight?[13]:[])]
}
