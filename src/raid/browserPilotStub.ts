import type {RaidConfig,RaidInput,RaidSense} from './types.ts'

export const sandboxSupported=false
export async function openBrowserPilot(_source:string,_seed:number,_id:number,_rules?:RaidConfig['rules']){
  throw Error('当前版本不支持浏览器端 AI 沙盒，请使用 R10')
}
export async function validatePilotSource(_source:string,_config:RaidConfig,_seat:number){
  return {ok:false as const,error:'当前版本不支持浏览器端 AI 沙盒，请使用 R10'}
}
export type SandboxPilot={usage:{calls:number,load:number,peak:number,total:number},tick:(v:RaidSense)=>RaidInput,dispose:()=>void}
