// Keep historical player controls when a previous release is rebuilt.
// Never couple a replay's simulation version to the local input settings.
declare const R13_EDITION:boolean
export const motion13=typeof R13_EDITION!=='undefined'&&R13_EDITION
