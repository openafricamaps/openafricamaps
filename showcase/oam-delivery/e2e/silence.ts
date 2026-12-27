/**
 * Aucun son pendant les essais. `--mute-audio` coupe le son de Chrome, mais pas
 * la voix de Windows, qui parle en dehors de lui : elle est donc remplacée avant
 * le chargement de chaque page. Les phrases sont gardées pour être vérifiées.
 */
export function muteVoice(): void {
  const page = window as Window & { __said?: string[]; __rang?: number };
  if (page.__said) return;
  const said: string[] = [];
  const voice = {
    speaking: false,
    pending: false,
    paused: false,
    onvoiceschanged: null,
    speak: (words: SpeechSynthesisUtterance) => {
      said.push(words.text);
      setTimeout(() => {
        words.onstart?.call(words, new Event('start') as SpeechSynthesisEvent);
        words.onend?.call(words, new Event('end') as SpeechSynthesisEvent);
      }, 0);
    },
    cancel() {},
    pause() {},
    resume() {},
    getVoices: () => [],
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => true,
  };
  Object.defineProperty(page, '__said', { value: said });
  Object.defineProperty(page, 'speechSynthesis', { value: voice });
  const real = globalThis.SpeechSynthesis?.prototype;
  if (real) real.speak = voice.speak;
  // La sonnerie du comptoir : on compte les notes, aucune ne sort.
  page.__rang = 0;
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
    page.__rang! += 1;
    this.disconnect();
    start.call(this, when);
  };
}

export const QUIET_ARGS = ['--mute-audio'];
