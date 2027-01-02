import {readFileSync} from 'node:fs'
export const lineup={
 H:['掠阵','volt:heavy:PPLRRRRS:horizon','right','pass15c'],
 I:['掠阵','raven:heavy:PPLRRRRS:horizon','trail','pass15c'],
 J:['掠阵','falcon:heavy:PPLRRRRS:horizon','mask','pass15c'],
 K:['掠阵','wisp:heavy:PPLRRRRS:horizon','pincer','pass15c'],
 L:['掠阵','orca:heavy:PPLRRRRS:horizon','cover','pass15c'],
 M:['越岭','wisp:classic:PPDDSSFF:twin','mask','ridge15b'],
 N:['回钩','raven:classic:MMMMSSLB:standard','left','hook15b'],
 O:['疾矢','raven:classic:PPDDSSFF:twin','cruise','lance15'],
 P:['回钩','volt:classic:MMMMSSLB:standard','trail','hook15b']
}
export function formation(id){
 const [name,kit,entry,file]=lineup[id]
 const source=readFileSync(new URL('../../../examples/raid/'+file+'.js',import.meta.url),'utf8')
 return {name,maps:{},default:{entry,kits:[kit,kit],pilots:[file,file]},sources:{[file]:source}}
}
