import { css, setWorkerUrl, workerSource } from './engine';

/** What a map needs from the page: a box, a style sheet and a worker. */

export function findContainer(target: string | HTMLElement): HTMLElement {
  if (typeof document === 'undefined') {
    throw new Error(
      'OamMap needs a browser: create it once the page is shown, for instance in useEffect() with React.',
    );
  }
  if (typeof target !== 'string') {
    if (target?.nodeType === 1) return target;
    throw new Error(
      'OamMap: the container is not an element. Create the map once the element exists.',
    );
  }
  const element = document.querySelector<HTMLElement>(target);
  if (element) return element;
  const hint = document.getElementById(target)
    ? ` For an id, write "#${target}".`
    : ' Create the map once the element exists.';
  throw new Error(`OamMap: no element matches "${target}".${hint}`);
}

const HOST = 'data-oam-map-container';
// `:where` weighs nothing: any rule of the application wins. The outline goes
// inside, since the map hides what goes over its edges.
const HOST_RULES = `:where([${HOST}]){position:relative}
:where([${HOST}] .maplibregl-canvas:focus-visible){outline:3px solid #2563EB;outline-offset:-3px}`;

/** Adds the box of the map; returns it with what takes it away. */
export function openBox(container: HTMLElement): {
  box: HTMLElement;
  close: () => void;
} {
  if (container.hasAttribute(HOST)) {
    throw new Error(
      'OamMap: this container already has a map. Call destroy() on it first.',
    );
  }
  addStyles(container);
  container.setAttribute(HOST, '');
  const box = document.createElement('div');
  // In a box of its own, the map leaves the styles of the container alone.
  box.style.cssText = 'position:absolute;inset:0;border-radius:inherit';
  container.append(box);
  if (container.clientWidth > 0 && container.clientHeight === 0) {
    console.warn(
      'OamMap: the container has no height, so the map is invisible. Give it one, e.g. height: 400px.',
    );
  }
  return {
    box,
    close: () => {
      box.remove();
      container.removeAttribute(HOST);
    },
  };
}

const sheets = new WeakMap<Document, CSSStyleSheet>();

/** Once per page, or per shadow root; kept for the next maps. */
function addStyles(container: HTMLElement): void {
  const page = container.ownerDocument;
  const node = container.getRootNode();
  const root = 'host' in node ? (node as ShadowRoot) : page;
  const text = `${css}\n${HOST_RULES}`;
  if ('adoptedStyleSheets' in root && page.defaultView) {
    let sheet = sheets.get(page);
    if (!sheet) {
      sheet = new page.defaultView.CSSStyleSheet();
      sheet.replaceSync(text);
      sheets.set(page, sheet);
    }
    if (!root.adoptedStyleSheets.includes(sheet)) {
      root.adoptedStyleSheets = [sheet, ...root.adoptedStyleSheets];
    }
    return;
  }
  // Browsers from before 2023.
  if (root.querySelector('style[data-oam-map-styles]')) return;
  const style = page.createElement('style');
  style.setAttribute('data-oam-map-styles', '');
  style.textContent = text;
  (root === page ? page.head : root).prepend(style);
}

let ownWorkerUrl: string | undefined;

/** The workers are shared by every map, so the address of theirs is too. */
export function prepareWorker(workerUrl?: string): void {
  if (workerUrl) {
    setWorkerUrl(workerUrl);
  } else if (!ownWorkerUrl) {
    ownWorkerUrl = URL.createObjectURL(
      new Blob([workerSource], { type: 'text/javascript' }),
    );
    setWorkerUrl(ownWorkerUrl);
  }
}
