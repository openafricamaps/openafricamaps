import { setting } from './runtime-settings';

export const MAX_OPERATOR_NAME = 120;
export const MAX_OPERATOR_CONTACT = 200;

/** Address of a page (http or https) or of a mailbox, as a link; `null` otherwise. */
export function contactLink(text: string): string | null {
  const value = text.trim();
  if (value.length > MAX_OPERATOR_CONTACT) return null;
  if (/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(value)) {
    return `mailto:${value}`;
  }
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** Who runs this installation, shown on the legal page; `null` when not told. */
export function operator(): {
  name: string;
  contact: { text: string; href: string } | null;
} | null {
  const name = setting('OAM_OPERATOR_NAME')?.trim().slice(0, MAX_OPERATOR_NAME);
  const text = setting('OAM_OPERATOR_CONTACT')?.trim() ?? '';
  const href = contactLink(text);
  if (!name && !href) return null;
  return { name: name || text, contact: href ? { text, href } : null };
}
