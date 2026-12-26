'use client';

import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { NameScene as Made } from './scene/name';

/** The end of the page: the name, in three dimensions. It moves only while it is on screen. */
export function NameScene({ label, pause, play }: { label: string; pause: string; play: string }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Made | null>(null);
  const seen = useRef(false);
  const [state, setState] = useState<'waiting' | 'still' | 'moving' | 'paused'>('waiting');
  const paused = useRef(false);

  useEffect(() => {
    let left = false;
    let asked = false;
    const start = async () => {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const { createName } = await import('./scene/name');
      if (left) return;
      const made = await createName(canvas.current!, still);
      if (left) return made.destroy();
      scene.current = made;
      made.setRunning(seen.current && !paused.current);
      setState(still ? 'still' : 'moving');
    };
    // Loaded a little before it is seen; then stopped each time it is not.
    const early = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || asked) return;
      asked = true;
      early.disconnect();
      // Without WebGL, the name written in the page stays.
      start().catch((error) => console.warn('No 3D scene:', error));
    }, { rootMargin: '900px' });
    const now = new IntersectionObserver(([entry]) => {
      seen.current = entry.isIntersecting;
      scene.current?.setRunning(seen.current && !paused.current);
    }, { threshold: 0.15 });
    early.observe(root.current!);
    now.observe(root.current!);
    return () => {
      left = true;
      early.disconnect();
      now.disconnect();
      scene.current?.destroy();
      scene.current = null;
    };
  }, []);

  const toggle = () => {
    paused.current = !paused.current;
    scene.current?.setRunning(seen.current && !paused.current);
    setState(paused.current ? 'paused' : 'moving');
  };

  return (
    <div ref={root} className={`name-scene ${state === 'waiting' ? '' : 'is-ready'}`}>
      <p aria-hidden>OpenAfricaMaps</p>
      <canvas ref={canvas} role="img" aria-label={label} />
      {(state === 'moving' || state === 'paused') && (
        <button type="button" onClick={toggle} aria-label={state === 'paused' ? play : pause}>{state === 'paused' ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}</button>
      )}
    </div>
  );
}
