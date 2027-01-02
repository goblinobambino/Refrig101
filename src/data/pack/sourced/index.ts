/** Every written topic, each from published documents. Keep an id once it has shipped: notes, favourites and checks hang on it. */
// BC first, then Alberta: the order the person works in.
import * as bc from './bc'; import * as bcsafety from './bcsafety'; import * as alberta from './alberta'; import * as ammonia from './ammonia'; import * as shock from './shock'; import * as general from './general';
const all = [bc, bcsafety, alberta, ammonia, shock, general];
export const sources = all.flatMap(a => a.sources), entries = all.flatMap(a => a.entries);
