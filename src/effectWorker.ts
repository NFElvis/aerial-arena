import {exteriorLoop} from './finaleAudioDsp.ts'
import {gunIds} from './catalog.ts'
import {effectSample,textures} from './impactAudio.ts'

// Generate the first variant of every sound before its alternates. Transfer
// ownership of the arrays to the page, without opening an audio device.
for(let take=0;take<6;take++){
  const kinds=take<4?[...textures,...gunIds]:gunIds
  for(const kind of kinds){
    const sample=effectSample(kind,take)
    self.postMessage({key:kind+take,sample},{transfer:[sample.buffer]})
  }
  if(take===0){
    // Rendering a loop on the first finale frame can stall the camera.
    // Send our three original beds after the highest priority short effects.
    const finale=[exteriorLoop(false),exteriorLoop(true),exteriorLoop(true,1)]
    self.postMessage({finale},{transfer:finale.map(samples=>samples.buffer)})
  }
}
self.postMessage(null)
