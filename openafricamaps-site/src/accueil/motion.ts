import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText, DrawSVGPlugin);

export const MOVES = '(prefers-reduced-motion: no-preference)';
export const WIDE = '(min-width: 900px)';

export { gsap, ScrollTrigger, SplitText, useGSAP };
