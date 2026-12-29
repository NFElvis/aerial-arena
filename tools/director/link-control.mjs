import {createInterface} from 'node:readline/promises'
import {networkInterfaces} from 'node:os'
import {privateIP} from './link/protocol.mjs'
import {linkCommand,parseLink} from './link.mjs'
import {need} from '../duet/files.mjs'
const ui=createInterface({input:process.stdin,output:process.stdout})
async function questions(){
  console.log('苍穹竞技场 · 双机教学\n1  本机双进程模拟\n2  两台电脑脚本联调\n3  正式双机录制（两台电脑都会调用模型）')
  const mode=(await ui.question('选择 1 / 2 / 3，默认 1　')).trim()||'1'
  need(['1','2','3'].includes(mode),'选择无效')
  const id=(await ui.question('本期课号，英文字母开头，继续上一期请填原课号　')).trim()
  const resume=(await ui.question('恢复已中断的课堂吗？输入 Y 恢复，回车新开　')).trim().toUpperCase()==='Y'
  const opt=resume?['--resume']:[]
  if(mode==='1')return ['simulate',id,...opt]
  const addrs=Object.values(networkInterfaces()).flat().filter(x=>!x.internal&&privateIP(x.address)).map(x=>x.address)
  console.log('主机私有网络地址　'+addrs.join(' / '))
  const host=(await ui.question('输入朋友可以连接的本机私有网络地址　')).trim()
  need(addrs.includes(host),'请选本机已有的内网地址')
  if(mode==='3')need((await ui.question('正式录制会调用两边账号并使用额度。输入 LIVE 开始　')).trim()==='LIVE','取消正式课堂')
  return ['host',id,host,mode==='3'?'--live':'--offline',...opt]
}
try{
  const args=await questions()
  ui.close()
  parseLink(args)
  await linkCommand(args)
}catch(e){console.error('未能继续',e.message);process.exitCode=1}
finally{ui.close()}
