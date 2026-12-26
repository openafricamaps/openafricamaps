'use client';

import { useRef } from 'react';
import { gsap, MOVES, useGSAP } from './motion';

/**
 * Brings its content in as it enters the screen: texts marked `data-in` rise,
 * lines marked `data-draw` draw themselves. Without JavaScript or with reduced
 * motion, everything is simply there.
 */
export function Reveal({ children, className }: { children: React.ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOVES, () => {
        const enter = { trigger: root.current, start: 'top 78%', once: true };
        const texts = root.current!.querySelectorAll('[data-in]');
        const lines = root.current!.querySelectorAll('[data-draw]');
        // Not `autoAlpha`: links and buttons further down must stay in reach of the Tab key.
        if (texts.length) gsap.from(texts, { y: 34, opacity: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out', scrollTrigger: enter });
        if (lines.length) gsap.from(lines, { drawSVG: 0, duration: 1.1, stagger: 0.09, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset', scrollTrigger: enter });
        const points = root.current!.querySelectorAll('[data-point]');
        if (points.length) gsap.from(points, { scale: 0, transformOrigin: '50% 50%', duration: 0.4, delay: 0.7, ease: 'power3.out', scrollTrigger: enter });
      });
    },
    { scope: root },
  );
  return <div ref={root} className={className}>{children}</div>;
}
