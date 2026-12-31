/* Runs before anything is painted: day or night? What was chosen stays on this phone (src/theme.js), otherwise the phone decides.
   And which look (src/looks.css): the copy to try offers three in its banner; a page may name one as its own default (data-look-default). */
(() => {
  const dark = matchMedia('(prefers-color-scheme:dark)'), root = document.documentElement; let now = 'auto'; try { now = localStorage.getItem('gn:theme') || now; } catch {}
  const LOOKS = ['fresh', 'vivid', 'deep'], BAR = { fresh: ['#4F46E5', '#0D0F17'], vivid: ['#7C3AED', '#160B24'], deep: ['#0C2B22', '#07090B'] };
  let look = root.dataset.lookDefault || ''; try { const s = localStorage.getItem('gn:look'); if (s) look = s; } catch {}
  const q = new URLSearchParams(location.search).get('look'); if (q) look = q;
  const set = t => {
    if (typeof t === 'string') now = t; const night = now === 'night' || (now !== 'day' && dark.matches); root.dataset.theme = night ? 'night' : 'day';
    if (LOOKS.includes(look)) root.dataset.look = look; else delete root.dataset.look;
    document.querySelector('meta[name="theme-color"]').content = BAR[look]?.[night ? 1 : 0] || (night ? '#0B1735' : '#21468B');
  };
  const mark = () => document.querySelectorAll('[data-pick-look]').forEach(a => a.toggleAttribute('aria-current', a.dataset.pickLook === (LOOKS.includes(look) ? look : 'old')));
  set(); dark.addEventListener('change', () => { set(); dispatchEvent(new Event('gn-theme')); }); window.GN_THEME = set;
  if (root.dataset.lookDefault) {
    addEventListener('DOMContentLoaded', mark);
    addEventListener('click', e => { const a = e.target.closest?.('[data-pick-look]'); if (!a) return; e.preventDefault(); look = a.dataset.pickLook; try { localStorage.setItem('gn:look', look); } catch {} set(); mark(); dispatchEvent(new Event('gn-theme')); });
  }
})();
