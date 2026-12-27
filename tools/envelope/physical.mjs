import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {energyFlight} from './energy-plugin.mjs'
import {physicalFlight} from './physical-plugin.mjs'

// Exactly the same entry point as the offline page. No edits to the
// first-cup source files or WASM worker. All pilots in a game share a step.
const compiled=await build({absWorkingDir:fileURLToPath(new URL('../../',import.meta.url)),
  stdin:{loader:'ts',resolveDir:fileURLToPath(new URL('../../',import.meta.url)),contents:[
    "export * from './src/e2/session.ts'",
    "export {practiceStep as entryStep,flightFor as entryFor} from './src/e3/session.ts'"
  ].join('\n')},plugins:[energyFlight,physicalFlight],
  format:'esm',target:'es2022',write:false,bundle:true})
export const flight=await import('data:text/javascript;base64,'+
  Buffer.from(compiled.outputFiles[0].contents).toString('base64'))
export const {practiceStep,entryStep,entryFor}=flight
