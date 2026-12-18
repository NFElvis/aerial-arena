import {compile} from './brain.ts'
import {budget} from './contestRules.ts'

// The same finite work budgets as a contest, with practice observations
// and the existing play seed. A host scheduling delay must not look like
// an expensive ace decision. The contest watchdog still guards the VM.
export const compileAce=(source:string)=>compile(source,{competition:budget})
