// A compile-time switch only. Direct Node imports use the offline defaults.
declare const PUBLIC_SITE:boolean
export const publicSite=typeof PUBLIC_SITE!=='undefined'&&PUBLIC_SITE
