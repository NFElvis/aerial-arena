import type {PerspectiveCamera} from 'three'
import {pairView} from '../chase.ts'
import {endingShot} from '../duelEnd.ts'
import {storyCamera} from '../finishStory.ts'
import {placeAfterimage} from '../afterimage.ts'
import {placePortrait,type EndPortrait} from '../endPortrait.ts'
import type {Lens141} from './ending141.ts'

// Mirror the default E8 camera path. In particular, the missile camera
// may decline a track through a building. The fallback is the close lens,
// not whichever unrelated missile happens to be nearest in a team fight.
export function placeEnding141(cam:PerspectiveCamera,lens:Lens141,portrait?:EndPortrait){
  const {id,screen,shot,film,ending}=lens
  const {plan,frames}=ending
  const narrow=Math.max(1,1.34/cam.aspect)
  if(storyCamera(cam,screen,id,narrow,film)){
    if(portrait&&!portrait.quiet&&film.cut==='hero'){
      placeAfterimage(cam,plan,shot.image,screen,id,film,shot.effect,d=>endingShot(plan,frames,plan.hero+d).effect)
    }
  }else if(film.cut==='pair'||!shot.close)pairView(cam,screen.p[id],screen.p[1-id],narrow)
  else placePortrait(cam,screen.p[id],screen.p[1-id],id,narrow,shot.close,portrait,shot.effect)
}
