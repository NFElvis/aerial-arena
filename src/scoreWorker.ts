import {renderScore} from './scoreRenderer.ts'
import type {Track} from './score.ts'
// The bundler embeds this small synthesizer, not multiple encoded songs.
// Music rendering never touches game state or the main animation frame.
self.onmessage=(event:MessageEvent<Track>)=>{
  const pcm=renderScore(event.data)
  self.postMessage(pcm,{transfer:[pcm.left.buffer,pcm.right.buffer]})
}
