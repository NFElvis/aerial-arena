/**
 * Optional, offline reconstruction of the island tile. Not a game build step.
 * Save the three JPGs listed at assets/realism/water/sources.json into a
 * local directory under their original filenames. From the project root:
 *   node tools/pack-water.mjs <directory>
 * The checked-in mask stays untouched if inputs or encoder output differ.
 */
import sharp from 'sharp'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
const dir=process.argv[2]
if(!dir)throw Error('Expected a local directory of the three original 1K diffuse JPGs')
const {textures:[{inputs,files:[output]}]}=JSON.parse(await readFile('assets/realism/water/sources.json','utf8'))
const digest=data=>createHash('sha256').update(data).digest('hex')
const dim=640,raw=Buffer.alloc(dim*dim*3)
for(const [i,entry] of inputs.entries()){
  const file=await readFile(join(dir,entry.file))
  if(digest(file)!==entry.sha256)throw Error(entry.id+' source checksum mismatch')
  const channel=await sharp(file).resize(dim,dim).extractChannel('red').raw().toBuffer()
  const freq=Array.from(channel).sort((a,b)=>a-b)
  const [lo,hi]=[.008,.992].map(q=>freq[Math.floor(q*freq.length)])
  if(lo!==entry.lo||hi!==entry.hi)throw Error(entry.id+' decode or resize mismatch')
  for(let j=0;j<dim*dim;j++)
    raw[3*j+i]=Math.round(Math.max(0,Math.min(255,12+231*(channel[j]-lo)/(hi-lo))))
}
const tile=await sharp(raw,{raw:{width:dim,height:dim,channels:3}})
  .webp({quality:86,effort:5,smartSubsample:true}).toBuffer()
if(digest(tile)!==output.outputSha256)throw Error('WebP mismatch; check pinned Sharp and libvips versions')
await writeFile(output.output,tile)
console.log(output.output,tile.length,digest(tile))
