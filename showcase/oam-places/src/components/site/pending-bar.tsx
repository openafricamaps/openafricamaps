'use client';

import Link, { useLinkStatus } from 'next/link';
import type { ComponentProps } from 'react';
import { createPortal } from 'react-dom';

/** Un trait en haut de l'écran quand la page demandée tarde à venir. */
export function PendingBar() {
  return createPortal(
    <div role="status" className="pending-bar">
      <span className="sr-only">La page arrive…</span>
    </div>,
    document.body,
  );
}

function LinkPending() {
  return useLinkStatus().pending ? <PendingBar /> : null;
}

/**
 * Lien vers une fiche. La fiche n'a pas d'écran d'attente : le serveur doit
 * savoir si le lieu existe avant d'écrire quoi que ce soit, pour répondre 404.
 * Le trait dit donc que le clic est pris en compte.
 */
export function PlaceLink({ children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <LinkPending />
    </Link>
  );
}
