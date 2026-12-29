import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {energyFlight} from './energy-plugin.mjs'
import {physicalFlight} from './physical-plugin.mjs'

// Exactly the same entry point as the offline page. No edits to the
// first-cup source files or WASM worker. All pilots in a game share a step.
const compiled=await build({absWorkingDir:fileURLToPath(new URL('../../',import.meta.url)),
  stdin:{loader:'ts',resolveDir:fileURLToPath(new URL('../../',import.meta.url)),contents:[
    "export * from './src/e2/session.ts'",
    "export {practiceStep as entryStep,flightFor as entryFor} from './src/e3/session.ts'",
    "export {practiceStep as e4Step,flightFor as e4For} from './src/e4/session.ts'",
    "export {practiceStep as e5Step,flightFor as e5For} from './src/e5/session.ts'",
    "export {practiceStep as e6Step,flightFor as e6For} from './src/e6/session.ts'",
    "export {practiceStep as e7Step,flightFor as e7For} from './src/e7/session.ts'",
    "export {practiceStep as e8Step,flightFor as e8For} from './src/e8/session.ts'"
  ].join('\n')},plugins:[energyFlight,physicalFlight],
  format:'esm',target:'es2022',write:false,bundle:true})
export const flight=await import('data:text/javascript;base64,'+
  Buffer.from(compiled.outputFiles[0].contents).toString('base64'))
export const {practiceStep,entryStep,entryFor,e4Step,e4For,e5Step,e5For,e6Step,e6For,e7Step,e7For,e8Step,e8For}=flight
