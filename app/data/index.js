import pipe from './pipe.js'; import threaded from './threaded.js'; import threads from './threads.js';
import buttweld from './buttweld.js'; import socketweld from './socketweld.js'; import flanges from './flanges.js';
import supports from './supports.js'; import expansion from './expansion.js'; import r717 from './r717.js';
export const DB = {pipe, threaded, threads, buttweld, socketweld, flanges, supports, expansion, r717};
export const SIZES = pipe.sizes.filter(s => s.walls.length).map(s => s.nps);
export const DN = {'1/8':6,'1/4':8,'3/8':10,'1/2':15,'3/4':20,'1':25,'1-1/4':32,'1-1/2':40,'2':50,'2-1/2':65,'3':80,'3-1/2':90,'4':100,'5':125,'6':150,'8':200,'10':250,'12':300,'14':350,'16':400,'18':450,'20':500,'24':600};
