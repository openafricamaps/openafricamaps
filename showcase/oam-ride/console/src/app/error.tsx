'use client';

import { Failure } from '@/components/failure';

/** Le menu lui-même n'a pas pu se lire : on repart de zéro. */
export default function RootError() {
  return <Failure reset={() => location.reload()} />;
}
