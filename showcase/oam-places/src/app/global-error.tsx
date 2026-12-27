'use client';

/** Dernier recours, quand la mise en page elle-même échoue : sans style du guide. */
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="fr">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: '4rem 1.5rem', maxWidth: '40rem', margin: '0 auto' }}>
        <title>Erreur · OAM-Places</title>
        <h1>Le guide n’a pas pu s’ouvrir</h1>
        <p>L’erreur vient du guide, pas de vous. Réessayez dans un moment.</p>
        <button type="button" onClick={reset} style={{ font: 'inherit', padding: '0.6rem 1.2rem' }}>
          Réessayer
        </button>
      </body>
    </html>
  );
}
