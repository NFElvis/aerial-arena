import type {RaidConfig} from './types.ts'

// Unversioned practice recordings use the original R1 simulation.
export function since(rules:RaidConfig['rules'],revision:number){
  return rules!==undefined&&Number(rules.slice(1))>=revision
}
