import {arenas as fields} from './catalog.ts'

// Names that appear in menus, speech, exports and broadcasts belong to the
// presentation layer. The 0.35.1 referee signs the entire flight catalog.
export const arenas={...fields,city:{...fields.city,name:'霓湾新城'}}
