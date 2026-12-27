/**
 * Aucun test ne fait de bruit.
 *
 * Le guidage parle par `window.speechSynthesis`, et sous Windows cette voix sort
 * hors de Chrome : `--mute-audio` ne la coupe pas. Ce script remplace la synthèse
 * avant la première ligne de la page. Les phrases sont gardées, pour être
 * vérifiées, et jamais dites.
 */
declare global {
  interface Window {
    __said?: string[];
  }
}

export function muteVoice(): void {
  // Une page peut le recevoir deux fois : une fois suffit.
  if (window.__said) return;
  const said: string[] = [];
  const voice = {
    speaking: false,
    pending: false,
    paused: false,
    onvoiceschanged: null,
    speak: (words: SpeechSynthesisUtterance) => {
      said.push(words.text);
      setTimeout(() => words.onend?.call(words, new Event('end') as SpeechSynthesisEvent), 0);
    },
    cancel: () => undefined,
    pause: () => undefined,
    resume: () => undefined,
    getVoices: () => [],
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => true,
  };
  Object.defineProperty(window, '__said', { value: said });
  Object.defineProperty(window, 'speechSynthesis', { value: voice });
  // Même une copie prise ailleurs ne parlera pas.
  const real = globalThis.SpeechSynthesis?.prototype;
  if (real) real.speak = voice.speak;
}

/** Pour le son des médias. La voix, elle, est remplacée par `muteVoice`. */
export const MUTE_ARGS = ['--mute-audio'];
