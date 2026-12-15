// Neckster: the texts on the page in the chosen language (STR in strings.js) and the language menu.
import { NN, SNAME } from './music.js';
import { STR } from './strings.js';
import { $ } from './ui-kit.js';
import { st } from './state.js';
import { set } from './app.js';
export function L(k, v) {
  const T = STR[st.lang] || STR.en;
  let x = T[k];
  if (x == null) x = STR.en[k];
  if (x == null) return k;
  if (v) x = x.replace(/\{(\w+)\}/g, (_, n) => (v[n] != null ? v[n] : ''));
  return x;
}
export const H = k => L('h_' + k);
export const errText = p => (p && p.err ? L(p.err, { t: p.tok }) : '');
const SOLS = ['mi', 'Si', 'Sol', 'Ré', 'La', 'Mi'];
export const strLab = i => (NN === 'solf' ? SOLS[i] : SNAME[i]);
export function applyStatic() {
  document.documentElement.lang = st.lang === 'fr' ? 'fr' : 'en';
  document.title = L('doctitle');
  document.querySelectorAll('[data-i]').forEach(el => {
    el.textContent = L(el.dataset.i);
  });
  document.querySelectorAll('[data-i-aria]').forEach(el => el.setAttribute('aria-label', L(el.dataset.iAria)));
  document.querySelectorAll('[data-i-ph]').forEach(el => {
    el.placeholder = L(el.dataset.iPh);
  });
  document.querySelectorAll('.tip').forEach(b => {
    const p = b.previousElementSibling;
    b.setAttribute('aria-label', L('about', { x: p ? p.textContent : '' }));
  });
}
// Language menu at the bottom left, before the footer note: a button with the current flag and code opens a list of languages.
// Each language: code, short text, own name, flag (SVG; `k` keeps the clip-path ids unique on the page).
const LANGS = [
  [
    'en',
    'EN',
    'English',
    k =>
      `<svg class="flag" viewBox="0 0 60 30" width="28" height="14" aria-hidden="true"><clipPath id="ukc${k}"><path d="M0,0v30h60V0z"/></clipPath><clipPath id="ukt${k}"><path d="M30,15h30v15zv15H0zH0V0zV0h30z"/></clipPath><g clip-path="url(#ukc${k})"><path d="M0,0v30h60V0z" fill="#012169"/><path d="M0,0L60,30M60,0L0,30" stroke="#fff" stroke-width="6"/><path d="M0,0L60,30M60,0L0,30" clip-path="url(#ukt${k})" stroke="#C8102E" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/></g></svg>`,
  ],
  [
    'fr',
    'FR',
    'Français',
    () =>
      '<svg class="flag" viewBox="0 0 3 2" width="21" height="14" aria-hidden="true"><path d="M0,0h1v2H0z" fill="#002654"/><path d="M1,0h1v2H1z" fill="#fff"/><path d="M2,0h1v2H2z" fill="#CE1126"/></svg>',
  ],
];
const CHEV =
  '<svg class="chev" viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1,1l4,4l4,-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
$('langmenu').innerHTML = LANGS.map(
  ([v, code, name, flag]) =>
    `<button type="button" role="menuitemradio" tabindex="-1" data-v="${v}" lang="${v}">${flag('m' + v)}<b>${code}</b><span class="mute">${name}</span></button>`,
).join('');
export function langUi() {
  const cur = LANGS.find(x => x[0] === st.lang) || LANGS[0];
  $('langbtn').innerHTML = `${cur[3]('b')}<span>${cur[1]}</span>${CHEV}`;
  $('langbtn').setAttribute('aria-label', L('langbtn', { x: cur[2] }));
  $('langmenu')
    .querySelectorAll('[role=menuitemradio]')
    .forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === cur[0])));
}
{
  const btn = $('langbtn'),
    menu = $('langmenu'),
    items = () => [...menu.querySelectorAll('[role=menuitemradio]')],
    isOpen = () => !menu.hidden;
  const open = (at = 'cur') => {
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    const it = items();
    (at === 'last' ? it[it.length - 1] : it.find(b => b.getAttribute('aria-checked') === 'true') || it[0]).focus();
  };
  const close = (focus = true) => {
    if (!isOpen()) return;
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (focus) btn.focus();
  };
  btn.onclick = () => (isOpen() ? close() : open());
  btn.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      open(e.key === 'ArrowUp' ? 'last' : 'cur');
    }
  };
  menu.onclick = e => {
    const b = e.target.closest('[role=menuitemradio]');
    if (!b) return;
    close();
    if (b.dataset.v !== st.lang) set({ lang: b.dataset.v });
  };
  menu.onkeydown = e => {
    const it = items(),
      i = it.indexOf(document.activeElement);
    const go = j => {
      e.preventDefault();
      it[(j + it.length) % it.length].focus();
    };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(it.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') close(false);
  };
  document.addEventListener('click', e => {
    if (isOpen() && !e.target.closest('#langwrap')) close(false);
  });
}
