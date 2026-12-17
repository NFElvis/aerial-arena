import {effectSample,effectBank} from './impactAudio.ts'

// Transfer sample ownership to the page without opening an audio device.
for(const {kind,take,key} of effectBank){
  const sample=effectSample(kind,take)
  self.postMessage({key,sample},{transfer:[sample.buffer]})
}
self.postMessage(null)
