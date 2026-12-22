import {availableParallelism,freemem} from 'node:os'

export const maxHostJobs=32
const shortPool=20
export function checkHostJobs(n){
  if(!Number.isInteger(n)||n<1||n>maxHostJobs)throw Error('主办台并行数须为 1 至 '+maxHostJobs)
  return n
}

// The organiser also keeps the frozen verifier, compressed original and
// public replay in each worker. Rechecking a finished game can also hold
// up to 180 s of decoded frames. Reserve 384 MiB per worker for the pool.
// Eight seats already play 5,376 games in the first stage. Extra workers
// can amortise startup in that many games, but cost memory in short cups.
export function hostCapacity(seats=2,cores=availableParallelism(),memory=process.availableMemory?.()??freemem()){
  return Math.max(1,Math.min(seats>=8?maxHostJobs:shortPool,cores-1,Math.floor(memory/(384*1024*1024))))
}

// Re-reading both films and their complete frame history is more memory
// intensive than generating them. A manual choice applies to both phases.
export function hostPlan(seats,requested){
  const jobs=requested===undefined?hostCapacity(seats):checkHostJobs(requested)
  return {jobs,verifyJobs:requested??Math.min(jobs,shortPool)}
}

// A wall-clock watchdog aborts the host, not either entrant. Retry the same
// immutable input once with fresh VMs. Never retry a pilot penalty, bad
// recording, file error or any other exception.
export async function recoverHostAbort(play,note){
  try{return await play()}
  catch(error){
    if(error?.event?.type!=='host_abort'||error.event.unit!=='ms')throw error
    note(error.event)
    return play()
  }
}
