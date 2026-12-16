import type {Ending} from './duelEnd.ts'

type Timeline = Pick<Ending,'timed'|'duration'|'pre'|'run'|'hero'>
export function endTimeline({timed,duration,pre,run,hero}:Timeline) {
  // These positions are on the presentation clock, exactly like the slider.
  // Label the slow interval and contact independently of the selected angle.
  if(timed||duration<=0)return {mark:0,slow:0,hero:1,hasHero:false}
  const position=(time:number)=>Math.min(1,Math.max(0,time/duration))
  return {mark:position(pre),slow:position(run),hero:position(hero),hasHero:hero<duration}
}

export function setEndTimeline(track:HTMLElement,plan:Timeline){
  const marks=endTimeline(plan)
  track.style.setProperty('--mark',String(marks.mark))
  track.style.setProperty('--slow',String(marks.slow))
  track.style.setProperty('--hero',String(marks.hero))
  track.style.setProperty('--playhead','0')
  track.classList.toggle('hasHero',marks.hasHero)
}
