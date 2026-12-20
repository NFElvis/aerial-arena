// Public aliases only. Keep this module safe to bundle in Work.
export const target='dodge'
export const opponents=Object.freeze(['rookie','intercept','circle','pressure'])
export const drills=Object.freeze([target,...opponents])
export const practiceHint='可用靶机 '+target+'，实战陪练 '+opponents.join('、')+'。all 仅含四个实战陪练。'
