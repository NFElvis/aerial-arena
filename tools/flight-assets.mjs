import {readFile} from 'node:fs/promises'

// Both loops are small, fixed format PCM. Read only the sample bytes for
// synchronous setup on the first flight, without an MP3 decoder or padding.
export async function flightAssets(){
  const samples=await Promise.all(['turbine','exhaust'].map(async id=>{
    const wav=await readFile('assets/flight-audio/'+id+'.wav')
    if(wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,16)!=='WAVEfmt '||
      wav.readUInt32LE(16)!==16||wav.readUInt16LE(20)!==1||wav.readUInt16LE(22)!==1||
      wav.readUInt32LE(24)!==14700||wav.readUInt16LE(34)!==16||
      wav.toString('ascii',36,40)!=='data'||wav.readUInt32LE(40)!==wav.length-44||
      wav.length%2||wav.length>400000||wav.length<29444)throw Error('Invalid flight sample '+id)
    return [id,wav.subarray(44).toString('base64')]
  }))
  return Object.fromEntries(samples)
}
