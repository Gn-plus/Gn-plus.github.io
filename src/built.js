/* Lessons that are made of data: what stands in them is in the table `lessons`, how they look is les.txt, the same page for
   every course. A change there is a change of all of them at once. Who writes them, and how, is in tools/COURSE.md */
import PAGE from './les.txt';
import { isNight } from './theme.js';

export const isBuilt = f => !!f.path?.startsWith('gn/');
export const pageOf = data => PAGE.replace('{{data}}', () => JSON.stringify({ ...data, night: isNight() }).replace(/</g, '\\u003c'));
