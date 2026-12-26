/** What the reader chose. `system`: the theme of the device, followed when it changes. */
export const THEMES = ['light', 'dark', 'system'] as const;
export type Theme = (typeof THEMES)[number];

const KEY = 'oam.docs.theme';
const CHANGED = 'oam-docs-theme';
const DARK = '(prefers-color-scheme: dark)';
/** The colour of the browser around the page: `--page` in docs.css. */
const AROUND = { light: '#ffffff', dark: '#16110f' };

/** Run before the first paint, so that a dark page never starts white. */
export const FIRST_THEME = `(function(){var h=document.documentElement,t='system';try{t=localStorage.getItem('${KEY}')||t}catch{}`
  + `if(t!=='light'&&t!=='dark')t='system';var d=t==='dark'||t==='system'&&matchMedia('${DARK}').matches;h.dataset.theme=t;h.classList.toggle('dark',d);`
  + `var m=document.createElement('meta');m.name='theme-color';m.content=d?'${AROUND.dark}':'${AROUND.light}';document.head.append(m)})();`;

const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);

export const readTheme = (): Theme => {
  const { theme } = document.documentElement.dataset;
  return isTheme(theme) ? theme : 'system';
};

function show(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia(DARK).matches);
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? AROUND.dark : AROUND.light);
  window.dispatchEvent(new Event(CHANGED));
}

export function setTheme(theme: Theme) {
  try { localStorage.setItem(KEY, theme); } catch { /* Private window: only this page remembers. */ }
  show(theme);
}

/** Follows the choice, the device, and the other tabs of the documentation. */
export function followTheme(changed: () => void): () => void {
  const system = window.matchMedia(DARK);
  const onSystem = () => { if (readTheme() === 'system') show('system'); };
  const onStorage = ({ key, newValue }: StorageEvent) => { if (key === KEY || key === null) show(isTheme(newValue) ? newValue : 'system'); };
  window.addEventListener(CHANGED, changed);
  window.addEventListener('storage', onStorage);
  system.addEventListener('change', onSystem);
  // The device may have changed while the page was getting ready.
  onSystem();
  return () => {
    window.removeEventListener(CHANGED, changed);
    window.removeEventListener('storage', onStorage);
    system.removeEventListener('change', onSystem);
  };
}
