export const mixDefaults={flight:100,events:100,alerts:100}
export type Group=keyof typeof mixDefaults

// The music fader never passes through the effects compressor. Protect
// only the last few dB of combined peaks, without a detector, hold or
// recovery time that would pull down the music after loud events.
export function outputGraph(ctx:BaseAudioContext,destination:AudioNode){
  const out=ctx.createWaveShaper()
  const curve=new Float32Array(4097)
  for(let i=0;i<curve.length;i++){
    const x=(i-2048)/2048,amount=Math.abs(x)
    curve[i]=amount<=.84?x:Math.sign(x)*(.84+.15*Math.tanh((amount-.84)/.15))
  }
  out.curve=curve
  out.connect(destination)
  const compressor=ctx.createDynamicsCompressor()
  compressor.threshold.value=-11;compressor.knee.value=9;compressor.ratio.value=4
  compressor.attack.value=.006;compressor.release.value=.14
  compressor.connect(out)
  const flight=ctx.createGain(),events=ctx.createGain(),alerts=ctx.createGain()
  flight.connect(compressor);events.connect(compressor);alerts.connect(compressor)
  const music=ctx.createGain()
  music.connect(out)
  return {groups:{flight,events,alerts},music}
}
