/* Runs before anything is painted: day or night? What was chosen stays on this phone (src/theme.js), otherwise the phone decides. */
(() => {
  const dark = matchMedia('(prefers-color-scheme:dark)'), root = document.documentElement; let now = 'auto'; try { now = localStorage.getItem('gn:theme') || now; } catch {}
  const set = t => { if (typeof t === 'string') now = t; const night = now === 'night' || (now !== 'day' && dark.matches); root.dataset.theme = night ? 'night' : 'day'; document.querySelector('meta[name="theme-color"]').content = night ? '#0B1735' : '#21468B'; };
  set(); dark.addEventListener('change', () => { set(); dispatchEvent(new Event('gn-theme')); }); window.GN_THEME = set;
})();
