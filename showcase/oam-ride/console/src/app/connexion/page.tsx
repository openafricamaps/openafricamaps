import type { Metadata } from 'next';
import { LoginForm } from './form';

export const metadata: Metadata = { title: 'Connexion' };

export default async function LoginPage({ searchParams }: PageProps<'/connexion'>) {
  const { raison } = await searchParams;
  return (
    <main className="bg-board text-board-foreground grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative flex flex-col justify-end overflow-hidden px-8 pt-24 pb-10 sm:px-14 lg:pb-20">
        <TaxiRoof />
        <h1 className="relative max-w-[12ch] text-6xl leading-[0.95] sm:text-7xl">Le central tient la nuit.</h1>
        <p className="text-board-muted relative mt-5 max-w-[44ch] text-lg">
          Les chauffeurs allumés, les courses en route, les dossiers à valider et les tarifs de Bamako.
        </p>
      </section>
      <section className="bg-background text-foreground flex items-center px-8 py-12 sm:px-14">
        <div className="w-full max-w-sm">
          <h2 className="mb-6 text-3xl">Connexion</h2>
          <LoginForm notice={raison === 'expiree' ? 'Votre session a expiré. Reconnectez-vous.' : null} />
        </div>
      </section>
    </main>
  );
}

/** Un toit de taxi la nuit, son lumignon allumé. */
function TaxiRoof() {
  return (
    <svg viewBox="0 0 640 320" aria-hidden className="absolute inset-x-0 top-0 w-full lg:top-[8%]">
      <defs>
        <radialGradient id="halo" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#FFC21A" stopOpacity="0.42" />
          <stop offset="1" stopColor="#FFC21A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="380" cy="150" rx="300" ry="150" fill="url(#halo)" />
      <path d="M150 262c60-44 130-58 230-58s170 14 230 58l30 58H110z" fill="#23262E" />
      <path d="M150 262c60-44 130-58 230-58s170 14 230 58" fill="none" stroke="#4A4F5B" strokeWidth="3" />
      <rect x="296" y="192" width="168" height="14" rx="4" fill="#0B0C0F" />
      <path d="M306 192v-62a16 16 0 0 1 16-16h116a16 16 0 0 1 16 16v62z" fill="#FFC21A" />
      <text
        x="380"
        y="172"
        textAnchor="middle"
        fontFamily="Barlow Condensed"
        fontWeight="700"
        fontSize="48"
        letterSpacing="3"
        fill="#15171C"
      >
        TAXI
      </text>
    </svg>
  );
}
