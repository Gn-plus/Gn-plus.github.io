/* Runs before anything is painted: day or night? What was chosen stays on this phone (src/theme.js), otherwise the phone decides.
   The look (src/looks.css) is named on <html data-look>; it only sets the colour of the bar above. */
(() => {
  const dark = matchMedia('(prefers-color-scheme:dark)'), root = document.documentElement; let now = 'auto'; try { now = localStorage.getItem('gn:theme') || now; localStorage.removeItem('gn:look'); } catch {}
  const BAR = { academy: ['#FFFFFF', '#0C1222'] };
  const set = t => {
    if (typeof t === 'string') now = t; const night = now === 'night' || (now !== 'day' && dark.matches); root.dataset.theme = night ? 'night' : 'day';
    document.querySelector('meta[name="theme-color"]').content = BAR[root.dataset.look]?.[night ? 1 : 0] || (night ? '#0B1735' : '#21468B');
  };
  set(); dark.addEventListener('change', () => { set(); dispatchEvent(new Event('gn-theme')); }); window.GN_THEME = set;
})();
