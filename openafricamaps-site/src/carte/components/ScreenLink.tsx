import type { ComponentProps } from 'react';
import Link from 'next/link';
import { addressOf, go } from '../lib/route';

/** A link to a screen. It opens in place; in a new tab, it is a page like any other. */
export function ScreenLink({ to, ...props }: Omit<ComponentProps<typeof Link>, 'href'> & { to: string }) {
  return <Link {...props} href={addressOf(to)} prefetch={false} onNavigate={(event) => { event.preventDefault(); go(to); }} />;
}
