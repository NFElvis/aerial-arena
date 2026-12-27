import type {step,bot,create} from './core.ts'
import type {trimStart} from './aero.ts'

// A live flight carries its simulation entry point through takeovers and
// restarts. Original films use a bare step and the original defaults.
export type FlightStep=typeof step & {
  create?:typeof create
  bot?:typeof bot
  trim?:typeof trimStart
  comparison?:typeof step
  revision?:string
}
