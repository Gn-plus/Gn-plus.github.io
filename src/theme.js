/* Day or night. A choice stays on this phone; without one the phone itself decides. early.js puts it on the page
   before anything is painted, here it is only asked and changed. */
const KEY = 'gn:theme';
export const isNight = () => document.documentElement.dataset.theme === 'night';
export const chosen = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } };
export function choose(t) { try { t === 'auto' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, t); } catch {} window.GN_THEME?.(t); dispatchEvent(new Event('gn-theme')); }
