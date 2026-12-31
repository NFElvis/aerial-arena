declare module 'arena:raid-sandbox'{
  import type {RaidConfig,RaidInput,RaidSense} from './types.ts'
  export type SandboxUsage={calls:number,load:number,peak:number,total:number}
  export type SandboxPilot={
    usage:SandboxUsage
    tick(v:RaidSense):RaidInput
    dispose():void
  }
  export type PilotCheckResult=
    {ok:true,sampleAction:RaidInput,loadPolls:number,tickPolls:number}|
    {ok:false,error:string}
  export const sandboxSupported:boolean
  export function openBrowserPilot(source:string,seed:number,id:number,rules?:RaidConfig['rules']):Promise<SandboxPilot>
  export function validatePilotSource(source:string,config:RaidConfig,seat:number):Promise<PilotCheckResult>
}
