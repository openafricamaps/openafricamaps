import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { MARK_COLORS, markIcon, type Mark } from '../lib/marks';

export const MARK_RATIO = 2;
const SIZE = 34;
const images = new Map<string, ImageData>();

export const markImageId = ({ color, icon }: Pick<Mark, 'color' | 'icon'>) => `mark/${color}/${icon}`;
export const markImage = (id: string) => images.get(id);

/** Draws a round mark with its icon, once for each colour and icon. */
export async function drawMark(id: string): Promise<void> {
  if (images.has(id)) return;
  // React draws nothing at once while it is still updating the page.
  await new Promise((done) => setTimeout(done));
  const [, color, icon] = id.split('/');
  const picture = new Image(SIZE * MARK_RATIO, SIZE * MARK_RATIO);
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg(MARK_COLORS[color as Mark['color']].value, icon))}`;
  await picture.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * MARK_RATIO;
  const context = canvas.getContext('2d')!;
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  images.set(id, context.getImageData(0, 0, canvas.width, canvas.height));
}

function svg(color: string, icon: string): string {
  const holder = document.createElement('div');
  const root = createRoot(holder);
  flushSync(() => root.render(createElement(markIcon(icon), { size: 17, x: 8.5, y: 8.5, color: '#fff', strokeWidth: 2.2 })));
  const drawing = holder.innerHTML;
  root.unmount();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE * MARK_RATIO}" height="${SIZE * MARK_RATIO}">`
    + `<circle cx="17" cy="17" r="15" fill="#fff"/><circle cx="17" cy="17" r="13" fill="${color}"/>${drawing}</svg>`;
}
