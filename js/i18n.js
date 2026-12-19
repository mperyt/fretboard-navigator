// Neckster: the texts on the page in the chosen language (STR in strings.js) and the list of languages.
import { NN, SNAME } from './music.js';
import { STR } from './strings.js';
import { st } from './state.js';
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
// The languages offered in Preferences (the gear at the end of the header): code, short text, own name, flag
// (SVG; `k` keeps the clip-path ids unique on the page). A new language needs an entry here and a table in STR.
export const LANGS = [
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
