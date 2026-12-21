import {createInterface} from 'node:readline/promises'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {totals} from './cup-policy.mjs'
import {prepare} from './pack.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
async function main(){
  const io=createInterface({input:process.stdin,output:process.stdout})
  let count
  try{
    while(true){
      const choice=(await io.question('参赛人数 2～16，回车默认 8，输入 Q 取消　')).trim()
      if(choice.toUpperCase()==='Q')return
      if(!choice||/^(?:[2-9]|1[0-6])$/.test(choice)){count=Number(choice||8);break}
      console.log('请输入 2 到 16 之间的整数。')
    }
  }finally{io.close()}
  const size=totals(count)
  console.log(count+' 席，首轮 '+size.first+' 局，每人收到 '+size.personal+' 局，终版 '+size.final+' 局。首轮得分率占 30%，终版得分率占 70%，改版对照不计分。打包中，请保留窗口。')
  let i=1,name,dir,work
  do{
    name='cup-'+count+'p-'+String(i++).padStart(2,'0')
    dir=join(root,'versions','duets',name)
    work=resolve(root,'..','AA-'+name)
  }while(existsSync(dir)||existsSync(work))
  await prepare({name,count,dir,work})
  console.log('已创建，所有席位尚未开钟。请打开 '+join(work,'先看这里.html'))
  spawn('explorer.exe',[work],{windowsHide:true,stdio:'ignore'}).on('error',()=>{}).unref()
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
