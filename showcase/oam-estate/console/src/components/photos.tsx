'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';

/** Les photos en grand : une relecture commence par elles. */
export function Photos({ photos, title }: { photos: { id: string; url: string; small: string }[]; title: string }) {
  const [at, setAt] = useState(0);
  const current = photos[at];
  if (!current) return <p className="bg-sunk text-soft grid aspect-[4/3] place-items-center rounded-lg">Aucune photo.</p>;
  const move = (step: number) => setAt((at + step + photos.length) % photos.length);
  const arrow = 'absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-md bg-surface/90 text-ink hover:bg-surface';
  return (
    <div>
      <div className="bg-sunk relative overflow-hidden rounded-lg">
        {/* La taille est réservée : rien ne saute quand la photo arrive. */}
        <img src={current.url} alt={`${title}, photo ${at + 1} sur ${photos.length}`} className="aspect-[4/3] w-full object-contain" />
        {photos.length > 1 && (
          <>
            <button type="button" className={`${arrow} left-3`} onClick={() => move(-1)} aria-label="Photo précédente">
              <ChevronLeft aria-hidden />
            </button>
            <button type="button" className={`${arrow} right-3`} onClick={() => move(1)} aria-label="Photo suivante">
              <ChevronRight aria-hidden />
            </button>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <ul className="mt-2 flex gap-2 overflow-x-auto p-0.5">
          {photos.map((photo, index) => (
            <li key={photo.id}>
              <button
                type="button"
                onClick={() => setAt(index)}
                aria-label={`Photo ${index + 1}`}
                aria-current={index === at}
                className="aria-[current=true]:outline-olive block overflow-hidden rounded-md outline-2 outline-transparent"
              >
                <img src={photo.small} alt="" className="h-14 w-[4.7rem] object-cover" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
