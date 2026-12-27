import type { VehicleKind } from '@contract';

const INK = '#15171C';
const TAXI = '#FFC21A';

/** Départ : un rond, là où l'on se tient. Arrivée : le damier. */
export function Pin({ end }: { end: 'pickup' | 'dropoff' }) {
  return (
    <svg width={34} height={43} viewBox="0 0 38 48" role="img" aria-label={end === 'pickup' ? 'Départ' : 'Arrivée'}>
      <ellipse cx={19} cy={45} rx={6} ry={2.5} fill={INK} opacity={0.35} />
      <path
        d="M19 44C17 37 4 30 4 18a15 15 0 0 1 30 0c0 12-13 19-15 26z"
        fill={end === 'pickup' ? TAXI : INK}
        stroke={end === 'pickup' ? INK : TAXI}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      {end === 'pickup' ? (
        <circle cx={19} cy={18} r={5.5} fill={INK} />
      ) : (
        [0, 1, 2, 3].flatMap((row) =>
          [0, 1, 2, 3].map((column) =>
            (row + column) % 2 === 0 ? (
              <rect key={`${row}${column}`} x={11 + column * 4} y={10 + row * 4} width={4} height={4} fill={TAXI} />
            ) : null,
          ),
        )
      )}
    </svg>
  );
}

/** Le véhicule vu du ciel, nez en haut. En encre quand il a un client. */
export function VehicleTop({ kind, busy }: { kind: VehicleKind; busy: boolean }) {
  const paint = busy ? INK : TAXI;
  const edge = busy ? TAXI : INK;
  return (
    <svg width={42} height={42} viewBox="0 0 52 52" aria-hidden>
      {kind === 'car' ? (
        <>
          <path
            d="M18 12c1-4 4-5 8-5s7 1 8 5l1 8v18c0 5-3 7-9 7s-9-2-9-7V20z"
            fill={paint}
            stroke={edge}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          <path d="M19.5 20c4-2 9-2 13 0l-1.5 5h-10z" fill={edge} />
          <path d="M20.5 38h11l1-4.5h-13z" fill={edge} />
        </>
      ) : (
        <>
          <path d="M16 17h20" stroke={edge} strokeWidth={3.5} strokeLinecap="round" />
          <rect x={23} y={6} width={6} height={12} rx={3} fill={edge} />
          <rect x={23} y={35} width={6} height={12} rx={3} fill={edge} />
          <path
            d="M20.5 20c0-4 2-6 5.5-6s5.5 2 5.5 6l-1 17c0 3-1.5 4-4.5 4s-4.5-1-4.5-4z"
            fill={paint}
            stroke={edge}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}
