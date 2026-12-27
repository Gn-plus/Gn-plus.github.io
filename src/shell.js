/* The walls around every page: a menu at the side on a computer, a bar at the bottom on a phone. */
import { h, mount, icon, first, avatar } from './ui.js';
import { logo, crest } from './shared.js';
import { isNight, choose } from './theme.js';

const ROLE = { admin: 'الإدارة', instructor: 'انستراكتور', student: 'طالب' };
/* one tap to the other side of the day; "تلقائي" is on the account page */
export const dayNight = () => h('button.icon', { type: 'button', 'aria-label': isNight() ? 'الشكل النهاري' : 'الشكل الليلي', title: isNight() ? 'الشكل النهاري' : 'الشكل الليلي', onclick: () => choose(isNight() ? 'day' : 'night') }, icon(isNight() ? 'sun' : 'moon'));

/* nav: [{ r: route, t: text, i: icon, n: waiting, side: only on the side menu and under "more" }] · hero: the painting of the first page · find: opens the search */
export function shell(app, { bar, nav, tab, body, hero, who, out, me = 'account', find }) {
  const on = x => x.r === tab ? 'page' : null, badge = n => n > 0 && h('span.count', null, n, h('span.vh', null, ' محتاجين منك'));
  const item = x => h('a', { href: '#' + x.r, 'aria-current': on(x) }, icon(x.i), h('span', null, x.t), badge(x.n));
  const main = nav.filter(x => !x.side), side = nav.filter(x => x.side);
  const more = side.length > 0 && { r: 'more', t: 'المزيد', i: 'more', n: side.reduce((a, x) => a + (x.n || 0), 0) };
  /* a student of an academy sees its sign first, and the platform's beside it */
  const sign = () => who.academy && who.academy.slug !== 'gn' && crest(who.academy) ? [crest(who.academy), h('i', { 'aria-hidden': 'true' }), logo()] : logo();
  mount(app, bar?.(), h('div.shell', null,
    h('aside.side', null, h('a.mark', { href: '#', 'aria-label': 'GN+\u200e الرئيسية' }, sign()), find && h('button.zoek', { type: 'button', onclick: find }, icon('search'), 'بحث', h('kbd', null, 'Ctrl K')),
      h('nav.menu', { 'aria-label': 'أقسام المنصة' }, nav.map(item)),
      h('div.mine', null, h('a', { href: '#' + me }, avatar(who.name), h('span', null, h('b', null, first(who.name)), h('small', null, ROLE[who.role]))), dayNight(), out && h('button.icon', { type: 'button', 'aria-label': 'خروج', title: 'خروج', onclick: out }, icon('out')))),
    h('div.page', null,
      h('header.top', { cls: hero ? `over ${hero.classList.contains('dag') ? 'dag' : ''}` : '' }, h('a.mark', { href: '#', 'aria-label': 'GN+\u200e الرئيسية' }, sign()), find && h('button.icon', { type: 'button', 'aria-label': 'بحث في المنصة', onclick: find }, icon('search')), dayNight(), h('a.to-me', { href: '#' + me, 'aria-label': 'حسابي' }, avatar(who.name))),
      !hero && h('div.band'), h('main', null, hero, h('div.wrap', null, body))),
    h('nav.dock', { 'aria-label': 'أقسام المنصة' }, main.map(item), more && h('a', { href: '#more', 'aria-current': tab === 'more' || side.some(on) ? 'page' : null }, icon(more.i), h('span', null, more.t), badge(more.n)))));
}

/* what does not fit in the bar at the bottom */
export const morePage = (nav, who, out) => [h('h1', null, 'المزيد'),
  h('ul.list', null, nav.filter(x => x.side).map(x => h('li', null, h('a.item', { href: '#' + x.r }, h('span.sign', null, icon(x.i)), h('b.grow', null, x.t), x.n > 0 && h('span.count', null, x.n), icon('next'))))),
  h('div.mine.card', null, avatar(who.name), h('span.grow', null, h('b', null, who.name), h('small', null, ROLE[who.role])), out && h('button.btn.sm', { type: 'button', onclick: out }, icon('out'), 'خروج'))];
